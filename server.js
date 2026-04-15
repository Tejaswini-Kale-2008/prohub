require('dotenv').config({ path: __dirname + '/.env' });
const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' })); // Increase limit for base64 files

// Global configs are fetched dynamically from process.env during request
// Local object to store scan statuses temporarily (in memory)
const scans = {};

// Helper: login to Copyleaks
async function getCopyleaksToken() {
    const res = await axios.post("https://id.copyleaks.com/v3/account/login/api", {
        email: process.env.COPYLEAKS_EMAIL,
        key: process.env.COPYLEAKS_API_KEY
    });
    return res.data.access_token;
}

// 1. Submit Scan API called by Frontend
app.post('/api/scan', async (req, res) => {
    try {
        const { docId, base64, filename } = req.body;
        
        const currentEmail = process.env.COPYLEAKS_EMAIL?.trim();
        console.log("SERVER CHECKING EMAIL: ", currentEmail);
        
        if (!currentEmail || currentEmail === "YOUR_COPYLEAKS_EMAIL_HERE" || currentEmail === '"YOUR_COPYLEAKS_EMAIL_HERE"') {
            return res.status(400).json({ error: `Backend Copyleaks Email is not configured. Currently set to: ${currentEmail}` });
        }
        
        const accessToken = await getCopyleaksToken();
        // Copyleaks scanId must be lowercase and max 36 chars.
        const scanId = ("s-" + docId + "-" + Date.now().toString(36)).toLowerCase().substring(0, 36);
        
        const webhookUrl = `${process.env.WEBHOOK_BASE_URL}/api/webhook/{STATUS}/${scanId}`;
        
        await axios.put(`https://api.copyleaks.com/v3/scans/submit/file/${scanId}`, {
            base64: base64,
            filename: filename || "submission.txt",
            properties: {
                webhooks: {
                    status: webhookUrl
                }
            }
        }, {
            headers: { Authorization: "Bearer " + accessToken }
        });

        // Store initial state
        scans[scanId] = { status: 'submitted', score: null };
        res.json({ scanId, message: "Scan successfully submitted" });
    } catch (e) {
        let errDetail = e.message;
        if (e.response?.data) {
            errDetail = typeof e.response.data === 'string' ? e.response.data : JSON.stringify(e.response.data);
        }
        console.error("Submit Scan Error:", errDetail);
        res.status(500).json({ error: "Failed to submit scan: " + errDetail });
    }
});

// 2. Webhook Endpoint called by Copyleaks when finishes scanning
app.post('/api/webhook/:status/:scanId', (req, res) => {
    const { status, scanId } = req.params;
    console.log(`Received webhook for ${scanId} with status: ${status}`);
    
    if (status === 'completed') {
        const aggregatedScore = req.body?.results?.score?.aggregatedScore || 0;
        // In Copyleaks, aggregatedScore is a percentage. If it's missing, default to 0.
        // Usually paraphrasing/plagiarism score is 0-100.
        scans[scanId] = { status: 'completed', score: Math.round(aggregatedScore) };
    } else if (status === 'error') {
        scans[scanId] = { status: 'error', error: req.body?.error || "Unknown Error" };
    }
    
    res.status(200).send("Webhook Received");
});

// 3. Status Poll Endpoint called by Frontend
app.get('/api/scan/:scanId', (req, res) => {
    const scanId = req.params.scanId;
    const scanInfo = scans[scanId];
    if (!scanInfo) {
        return res.status(404).json({ error: "Scan not found" });
    }
    res.json(scanInfo);
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Backend server running on http://localhost:${PORT}`);
    console.log(`Ensure WEBHOOK_BASE_URL is pointing to a public URL (like ngrok) to this port.`);
});

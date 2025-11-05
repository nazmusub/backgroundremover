const express = require('express');
const multer = require('multer');
const { spawn } = require('child_process');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Configure multer
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 1,
    parts: 2
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.mimetype)) {
      return cb(new Error('Only JPEG, PNG, and WebP images are allowed'));
    }
    cb(null, true);
  }
});

// Initialize Python processor
function initializePythonProcessor() {
  return new Promise((resolve, reject) => {
    console.log('Initializing Python processor...');
    const pythonProcess = spawn('python', ['rembg_processor.py', '--initialize']);
    
    let errorOutput = '';
    pythonProcess.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    pythonProcess.on('close', (code) => {
      if (code !== 0) {
        console.error('Python processor initialization failed:', errorOutput);
        reject(new Error(`Initialization failed: ${errorOutput}`));
      } else {
        console.log('Python processor initialized successfully');
        resolve();
      }
    });
  });
}

// Initialize when app starts
initializePythonProcessor().catch(err => {
  console.error('Failed to initialize Python processor:', err);
});

// Background removal endpoint
app.post('/remove-background', upload.single('image'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image file provided' });
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rembg-'));
  const inputTempPath = path.join(tempDir, 'input.png');
  const outputTempPath = path.join(tempDir, 'output.png');

  try {
    // Write input file
    fs.writeFileSync(inputTempPath, req.file.buffer);

    // Set timeout (25 seconds)
    const timeout = 25000;
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error('Processing timeout exceeded'));
      }, timeout);
    });

    // Process the image
    const processingPromise = new Promise((resolve, reject) => {
      const pythonProcess = spawn('python', [
        'rembg_processor.py',
        inputTempPath,
        outputTempPath,
        '--model', 'u2netp' // Using lighter model
      ]);

      let errorOutput = '';
      pythonProcess.stderr.on('data', (data) => {
        errorOutput += data.toString();
      });

      pythonProcess.on('close', (code) => {
        if (code !== 0 || !fs.existsSync(outputTempPath)) {
          reject(new Error(`Processing failed: ${errorOutput}`));
        } else {
          resolve();
        }
      });
    });

    await Promise.race([processingPromise, timeoutPromise]);

    const imageBuffer = fs.readFileSync(outputTempPath);
    res.setHeader('Content-Type', 'image/png');
    res.send(imageBuffer);

  } catch (err) {
    console.error('Background removal error:', err);
    res.status(500).json({
      error: 'Background removal failed',
      details: err.message
    });
  } finally {
    // Cleanup
    try {
      if (fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    } catch (cleanupErr) {
      console.error('Cleanup error:', cleanupErr);
    }
  }
});

// Health endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    version: '1.3.0',
    limits: {
      maxFileSize: '5MB',
      timeout: '25s'
    }
  });
});

// Serve index file
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: 'File upload error', details: err.message });
  }
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

// Start server
app.listen(port, () => {
  console.log(`Background Removal API running at http://localhost:${port}`);
});
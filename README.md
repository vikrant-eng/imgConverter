# Smart Image Converter & Compressor

A production-ready full-stack image converter and compressor with a FastAPI backend, a React + TypeScript frontend, batch processing, downloads, and an optional OpenAI-powered recommendation layer.

## Folder Structure

```text
smart-image-converter/
├── app.py
├── backend/
│   ├── api/
│   ├── core/
│   ├── models/
│   └── services/
├── frontend/
│   └── src/
├── uploads/
├── output/
├── requirements.txt
└── .env.example
```

## Features

- Convert between `PNG`, `JPG`, `JPEG`, `WEBP`, `BMP`, `TIFF`, `GIF`, and `ICO`
- Compress images with lossy and lossless options
- Batch upload and batch processing
- Optional resize controls
- Per-file processing feedback in the UI
- Download single files or all batch outputs as a ZIP
- Optional OpenAI smart recommendations for best format and quality

## Backend Setup

1. Create and activate a virtual environment:

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   ```

2. Install Python dependencies:

   ```bash
   pip install -r requirements.txt
   ```

3. Copy the environment file and optionally add an OpenAI API key:

   ```bash
   cp .env.example .env
   ```

4. Run the backend:

   ```bash
   python app.py
   ```

The API will be available at `http://localhost:8000`.

## Frontend Setup

1. Move into the frontend app:

   ```bash
   cd frontend
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Start the Vite dev server:

   ```bash
   cp .env.example .env
   npm run dev
   ```

The frontend will run at `http://localhost:5173`.

## API Endpoints

- `POST /upload`
- `POST /convert`
- `POST /compress`
- `POST /batch-process`
- `POST /smart-recommendation`
- `GET /download/{filename}`
- `GET /download-all/{job_id}`

## OpenAI Smart Layer

If `OPENAI_API_KEY` is configured, the app can recommend:

- The best target format for the chosen usage
- Suggested compression quality
- Practical optimization notes

If no API key is present, the app falls back to built-in heuristics.

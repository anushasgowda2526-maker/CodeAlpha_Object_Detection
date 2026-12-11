# Vision AI – Intelligent Object Detection and Visual Analysis

Vision AI is an AI-powered object detection and visual analysis application developed using React, TypeScript, Node.js, Express and Google Gemini Vision.

The application analyzes images and sampled video frames, identifies visible objects, generates AI-estimated bounding boxes and provides detailed detection reports through a professional dashboard.

## Features

### 1. Image Object Detection
- Upload JPG, JPEG, PNG and WEBP images.
- Analyze images using Google Gemini Vision.
- Identify objects and classify them into categories.
- Display object descriptions and AI-estimated confidence.
- Visualize approximate bounding boxes using HTML Canvas.
- Download annotated images.
- Export detection results as JSON and CSV.

### 2. Video Analysis
- Upload and preview videos.
- Extract and analyze selected video frames.
- Identify objects in individual frames.
- Display frame timestamps and detection results.
- View object appearance summaries.
- Analyze up to 12 sampled frames per request.

### 3. Dashboard
- Total images analyzed.
- Objects identified.
- Videos processed.
- Object category distribution.
- Recent detection activity.

### 4. Detection History
- View previous analysis results.
- Open saved detection records.
- Delete individual records.
- Clear detection history.

### 5. Reports
- View detection summaries.
- Export reports.
- Download results in supported formats.

### 6. Settings
- Manage application preferences.
- Manage detection history.
- Access application configuration.

## Technology Stack

| Technology | Purpose |
|---|---|
| React | Frontend development |
| TypeScript | Application logic and type safety |
| Vite | Development and build tooling |
| Tailwind CSS | User interface styling |
| Node.js | Server runtime |
| Express.js | Backend API |
| Google Gemini API | AI-powered visual analysis |
| HTML Canvas | Bounding-box annotations |
| Lucide React | Interface icons |

## Project Structure

```text
CodeAlpha_Object_Detection/
│
├── assets/
│   └── images/
│
├── components/
│   ├── AnnotatedCanvas.tsx
│   ├── DashboardView.tsx
│   ├── ImageDetectionView.tsx
│   ├── VideoAnalysisView.tsx
│   ├── HistoryView.tsx
│   ├── ReportsView.tsx
│   ├── SettingsView.tsx
│   ├── Sidebar.tsx
│   ├── DetectionResultsPanel.tsx
│   └── ConfirmModal.tsx
│
├── types/
│   └── vision.ts
│
├── utils/
│   ├── canvasUtils.ts
│   ├── exportUtils.ts
│   └── storage.ts
│
├── App.tsx
├── main.tsx
├── index.css
├── index.html
├── server.ts
├── package.json
├── bun.lock
├── tsconfig.json
├── vite.config.ts
└── metadata.json
```

## Installation and Setup

### Prerequisites
- Node.js
- npm
- Google Gemini API key

### Step 1: Clone the Repository

```bash
git clone https://github.com/anushasgowda2526-maker/CodeAlpha_Object_Detection.git
```

### Step 2: Open the Project

```bash
cd CodeAlpha_Object_Detection
```

### Step 3: Install Dependencies

```bash
npm install
```

### Step 4: Configure the API Key

Create a `.env` file in the project root directory.

Add your Gemini API key:

```env
GEMINI_API_KEY=your_gemini_api_key
```

Get your API key from [Google AI Studio](https://aist

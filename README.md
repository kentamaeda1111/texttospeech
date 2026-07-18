# Transcript Reader

A local web app for manually reading aloud English narration lines from transcript files using ElevenLabs Text-to-Speech.

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy `.env.example` to `.env.local` and set your ElevenLabs API key:

```bash
cp .env.example .env.local
```

3. Start the dev server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Transcript format

Place plain-text files in `/transcript` (one file per episode). Each line:

```
speaker_id: line of dialogue text
speaker_id[emotion]: line of dialogue text
```

Emotion is optional and defaults to `neutral`. Examples:

```
henry_iv[pleading]: Your Holiness, Gregory! I'm so sorry!
kid: The Frankish Kingdom, founded by the Germanic peoples...
boniface_viii[shouting]: Excommunicated! Excommunicated!
```

## Voice mapping

Open [/voices](http://localhost:3000/voices) to assign ElevenLabs voices to each `speaker_id`. Mappings are stored in `config/voices.json` and can be edited via the UI or API.

Each entry stores `{ speakerId, voiceId, provider }` so the provider can be swapped later without restructuring data.

## Caching

Generated audio is cached in memory and on disk under `/cache` keyed by `(speaker_id, text, emotion, model_id)`, so re-clicking the same line does not call the API again during the session.

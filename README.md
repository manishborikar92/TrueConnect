# TrueConnect — Real Connections Feed

TrueConnect is a social platform built to showcase authentic connections online. It features a personalized "Real Connections" feed that discards traditional engagement metrics (like likes, shares, and comments) in favor of authenticity signals, relationship depth, semantic similarity, and time decay. It also includes natural language semantic search across posts.

This repository contains a full-stack solution featuring a **Laravel PHP API**, a **Python NLP embedding service**, a **PostgreSQL database with pgvector**, and a **React Native (Expo) mobile client**.

---

## Repository Structure

```
/backend          # Laravel PHP API layer (Auth, Feed, Interactions, Search)
/mobile           # React Native (Expo) mobile application
/python_service   # Python FastAPI embedding microservice (SentenceTransformers)
/sql              # SQL challenge queries
/docs             # Design assets, Technical Solution Document (TSD), and email drafts
```

---

## Technology Stack

- **Backend API**: Laravel 11, PHP 8.3, Laravel Sanctum (token-based auth)
- **Embedding Service**: Python 3.10, FastAPI, Uvicorn, SentenceTransformers (`all-MiniLM-L6-v2` model)
- **Database**: PostgreSQL 16 with `pgvector` extension
- **Mobile Client**: React Native (Expo SDK 57, TypeScript, Expo Router)
- **Testing**: PHPUnit / Laravel Feature Testing
- **Deployment/Containers**: Docker Compose

---

## Detailed Setup & Run Instructions

### Prerequisites
Make sure you have the following installed on your system:
- **Docker & Docker Compose** (for running PostgreSQL + pgvector)
- **PHP 8.3** (with `pdo_pgsql`, `pgsql`, `mbstring`, `curl`, and `fileinfo` extensions enabled)
- **Composer** (PHP package manager)
- **Python 3.10+** and `pip`
- **Node.js 18+** and `npm`

---

### Step 1: Start the Database Container
From the root directory, start the PostgreSQL container using Docker Compose:
```bash
docker compose up -d
```
This spins up PostgreSQL with the `pgvector` extension preloaded on port `5432` with credentials:
- **DB Name**: `trueconnect`
- **DB User**: `trueconnect`
- **DB Pass**: `trueconnect_pass`

---

### Step 2: Set Up & Run the Python Embedding Service
1. Navigate to the `/python_service` directory:
   ```bash
   cd python_service
   ```
2. Install the Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Start the embedding service:
   ```bash
   python main.py
   ```
   *Note: On first startup, the service will download the `all-MiniLM-L6-v2` sentence-transformer model (~80MB). If it is offline or fails to download, the service automatically falls back to a deterministic, unit-normalized mock embedding generator of 384 dimensions.*
   The service will start listening on `http://127.0.0.1:8001`.

---

### Step 3: Set Up & Run the Laravel Backend
1. Navigate to the `/backend` directory:
   ```bash
   cd backend
   ```
2. Copy the environment template:
   ```bash
   copy .env.example .env
   ```
3. Verify or update the database and service variables in `backend/.env`:
   ```ini
   DB_CONNECTION=pgsql
   DB_HOST=127.0.0.1
   DB_PORT=5432
   DB_DATABASE=trueconnect
   DB_USERNAME=trueconnect
   DB_PASSWORD=trueconnect_pass

   EMBEDDING_SERVICE_URL=http://127.0.0.1:8001
   ```
4. **Important (Windows/PowerShell)**: Before running any `php artisan` commands, configure PHP to load our local `php.ini` file by setting the environment variable in your terminal window:
   ```powershell
   $env:PHPRC="c:\Users\manis\Projects\TrueConnect"
   ```
   *If you skip this, PHP will throw a `Call to undefined function mb_split()` error since default system PHP configurations usually disable the mbstring extension.*

5. Run the database migrations (this enables `pgvector`, creates the tables, and builds the HNSW index):
   ```powershell
   php artisan migrate:fresh
   ```
6. Seed the database with the pre-configured test users, posts, and interactions:
   ```powershell
   php artisan db:seed
   ```
7. Start the Laravel development server:
   ```powershell
   php artisan serve --port=8000
   ```
   The API will be available on `http://127.0.0.1:8000`.

---

### Step 4: Set Up & Run the Mobile Client
1. Navigate to the `/mobile` directory:
   ```bash
   cd mobile
   ```
2. Install the Node packages:
   ```bash
   npm install
   ```
3. Run the client.
   * **For Web Mode**:
     ```bash
     npx expo start --web --clear
     ```
   * **For Android Emulator Mode**:
     1. Open your Android emulator in Android Studio.
     2. Open a terminal and run the packager advertising `127.0.0.1`:
        ```powershell
        $env:ANDROID_HOME="C:\Users\manis\AppData\Local\Android\Sdk"
        $env:ANDROID_SDK_ROOT="C:\Users\manis\AppData\Local\Android\Sdk"
        $env:REACT_NATIVE_PACKAGER_HOSTNAME="127.0.0.1"
        npx expo start --android --clear
        ```
     3. Enable loopback port routing on the host device:
        ```bash
        adb reverse tcp:8081 tcp:8081
        adb reverse tcp:8000 tcp:8000
        ```
   
   *Note: The app will automatically connect to `http://127.0.0.1:8000` (on iOS/Web) or `http://10.0.2.2:8000` (on Android Emulator).*

4. **Navigation Cleanup Note**:
   The mobile app's navigation was consolidated into a single-screen `Stack` router. The starter template's "Explore" tab, native tab controller (`app-tabs.tsx`), and splash screens have been deleted to comply with the project requirement of a single React Native Feed Screen.
   
5. **Profile Image Rendering**:
   Seeded profile avatars are rendered using `expo-image` rather than the default React Native `Image` component. This enables high-performance native parsing and rendering of SVG files directly from the database.

---

## Running the Test Suite

We have written a complete feature test suite verifying:
- **Post creation & authenticity calculation** (hype word detection and polished filters penalty)
- **Interaction logging** (views, reactions, and replies)
- **Feed ranking correctness** (follows, interaction weights, and time decay)
- **Semantic search behavior** (retrieval by pgvector cosine similarity)

To run the tests:
1. Ensure your PostgreSQL container is running.
2. Navigate to the `/backend` directory.
3. Set the local config environment variable and execute the test command:
   ```powershell
   $env:PHPRC="c:\Users\manis\Projects\TrueConnect"
   php artisan test
   ```

---

## SQL Challenge Deliverable
The raw SQL queries answering the SQL challenge tasks are located in:
**[`/sql/queries.sql`](file:///c:/Users/manis/Projects/TrueConnect/sql/queries.sql)**
- **D1**: Top 10 active users in the last 7 days.
- **D2**: Posts from users the given user interacts with most in the last 30 days.
- **D3**: Posts with 100+ views and zero reactions.
- **D4**: Spam detection (users with >20 posts in 24 hours).

---

## Technical Solution Document (TSD)
The complete Technical Solution Document detailing the system design is located in:
**[`/docs/TSD.md`](file:///c:/Users/manis/Projects/TrueConnect/docs/TSD.md)**

---

## Demo Video Plan & Script

The required video explanation should walk through the completed deliverables:
1. **Introduction**: Introduce yourself and state that you are presenting the TrueConnect Full-Stack take-home assessment.
2. **Backend & DB Demo**: Show the running Docker Postgres container, the FastAPI NLP service, and the Laravel API server. Run `php artisan test` to demonstrate the green test suite.
3. **Feed Ranking Walkthrough**: Explain the mathematical scoring formula. Show how raw posts get high authenticity scores, and how follows + interaction logging build relationship depth.
4. **Mobile App Demo**:
   - Open the React Native app. Show the Login screen with pre-filled test users (`manish@trueconnect.com`).
   - Log in and show the personalized Feed Screen. Point out the custom cards, user avatars, and the transparent HUD overlay when tapping items.
   - Show the transparency metrics on each post card (e.g. Authenticity %, Feed Rank, and Cosine Similarity) which demonstrate the algorithm is running.
   - Tap the React button to show the floating emoji menu, react to a post, and explain that the interaction is logged to update the relationship depth.
   - Write a new post and toggle "Contains Filters / Edits" to show that its authenticity score is calculated and it is added to the feed.
   - Use the semantic search bar at the top (e.g., search for "pasta" or "rain") and show the top 10 search results ordered by cosine similarity.

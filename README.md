# 🕷️ Web Scraper App

A full-stack web scraping tool built with **Python + Flask** that extracts structured data from any public website via a clean REST API and browser interface.

---

## ✨ Features

| Data Type  | Description                                      |
|------------|--------------------------------------------------|
| Headlines  | Extracts all H1–H6 heading tags                  |
| Links      | Collects all anchor tags with resolved URLs      |
| Images     | Gathers image sources and alt text               |
| Paragraphs | Pulls meaningful text content (>30 chars)        |
| Tables     | Parses HTML tables into structured rows/columns  |
| Metadata   | Title, description, OG tags, canonical URL, lang |

---

## 🛠️ Tech Stack

- **Backend:** Python, Flask, Flask-CORS
- **Parsing:** BeautifulSoup4, lxml
- **HTTP:** Requests
- **Frontend:** HTML, CSS, JavaScript

---

## 📁 Project Structure

```
scraper_app/
│
├── app.py              # Main Flask application & scraping logic
├── requirements.txt    # Python dependencies
├── templates/
│   └── index.html      # Frontend web interface
└── static/             # Static assets (CSS, JS, images)
```

---

## 🚀 Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/your-username/scraper_app.git
cd scraper_app
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Run the app

```bash
python app.py
```

### 4. Open in browser

```
http://127.0.0.1:5000
```

---

## 📡 API Reference

### `POST /api/scrape`

Scrape a URL and return structured data.

**Request Body (JSON):**

```json
{
  "url": "https://example.com",
  "types": ["headlines", "links", "images", "paragraphs", "tables", "metadata"]
}
```

**Response (JSON):**

```json
{
  "url": "https://example.com",
  "domain": "example.com",
  "status_code": 200,
  "elapsed_seconds": 1.23,
  "results": {
    "headlines": [...],
    "links": [...],
    "images": [...],
    "paragraphs": [...],
    "tables": [...],
    "metadata": {...}
  }
}
```

---

### `GET /api/health`

Check if the server is running.

**Response:**

```json
{ "status": "ok" }
```

---

## ⚙️ Configuration

| Setting        | Default | Description                  |
|----------------|---------|------------------------------|
| Host           | `0.0.0.0` | Server host                |
| Port           | `5000`  | Server port                  |
| Debug          | `True`  | Flask debug mode             |
| Timeout        | `10s`   | HTTP request timeout         |
| Max Links      | `200`   | Maximum links extracted      |
| Max Images     | `100`   | Maximum images extracted     |
| Max Paragraphs | `100`   | Maximum paragraphs extracted |
| Max Tables     | `10`    | Maximum tables extracted     |

---

## 🛡️ Error Handling

The app gracefully handles:
- ⏱️ **Timeout errors** — when the website takes too long to respond
- 🔌 **Connection errors** — invalid URL or no internet
- ❌ **HTTP errors** — 4xx / 5xx status codes
- 🔗 **Invalid URLs** — missing scheme or malformed input

---

## 📦 Dependencies

```
flask==3.0.3
flask-cors==4.0.1
requests==2.32.3
beautifulsoup4==4.12.3
lxml==5.2.2
```

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

---

## 🙋‍♀️ Author

Made with ❤️ by **Priya**

from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
import requests
from bs4 import BeautifulSoup
import json
import re
from urllib.parse import urljoin, urlparse
import time

app = Flask(__name__)
CORS(app)

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
}


def normalize_url(url: str) -> str:
    """Ensure URL has a scheme."""
    url = url.strip()
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    return url


def fetch_page(url: str, timeout: int = 10):
    """Fetch a web page and return (response, error_message)."""
    try:
        resp = requests.get(url, headers=HEADERS, timeout=timeout, allow_redirects=True)
        resp.raise_for_status()
        return resp, None
    except requests.exceptions.Timeout:
        return None, "Request timed out. The website took too long to respond."
    except requests.exceptions.ConnectionError:
        return None, "Connection error. Check the URL or your internet connection."
    except requests.exceptions.HTTPError as e:
        return None, f"HTTP error {e.response.status_code}: {e.response.reason}"
    except Exception as e:
        return None, f"Unexpected error: {str(e)}"


def scrape_headlines(soup, base_url):
    """Extract all heading tags."""
    headings = []
    for tag in ["h1", "h2", "h3", "h4", "h5", "h6"]:
        for el in soup.find_all(tag):
            text = el.get_text(strip=True)
            if text:
                headings.append({"level": tag.upper(), "text": text})
    return headings


def scrape_links(soup, base_url):
    """Extract all anchor tags with href."""
    links = []
    seen = set()
    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        if not href or href.startswith("#") or href.startswith("javascript:"):
            continue
        full_url = urljoin(base_url, href)
        if full_url in seen:
            continue
        seen.add(full_url)
        text = a.get_text(strip=True) or "[No text]"
        links.append({"text": text, "url": full_url})
    return links[:200]  # Cap at 200


def scrape_images(soup, base_url):
    """Extract all image tags."""
    images = []
    seen = set()
    for img in soup.find_all("img"):
        src = img.get("src") or img.get("data-src") or img.get("data-lazy-src")
        if not src:
            continue
        full_src = urljoin(base_url, src)
        if full_src in seen:
            continue
        seen.add(full_src)
        alt = img.get("alt", "").strip()
        images.append({"src": full_src, "alt": alt or "No description"})
    return images[:100]


def scrape_paragraphs(soup, base_url):
    """Extract paragraph text."""
    paragraphs = []
    for p in soup.find_all("p"):
        text = p.get_text(strip=True)
        if len(text) > 30:  # filter trivially short paragraphs
            paragraphs.append({"text": text})
    return paragraphs[:100]


def scrape_tables(soup, base_url):
    """Extract HTML tables as structured data."""
    tables = []
    for table in soup.find_all("table"):
        headers = []
        rows = []

        thead = table.find("thead")
        if thead:
            for th in thead.find_all(["th", "td"]):
                headers.append(th.get_text(strip=True))

        tbody = table.find("tbody") or table
        for tr in tbody.find_all("tr"):
            cells = [td.get_text(strip=True) for td in tr.find_all(["td", "th"])]
            if cells:
                rows.append(cells)

        if rows:
            tables.append({"headers": headers, "rows": rows[:50]})
    return tables[:10]


def scrape_metadata(soup, base_url):
    """Extract page metadata."""
    meta = {}

    title_tag = soup.find("title")
    meta["title"] = title_tag.get_text(strip=True) if title_tag else "N/A"

    desc = soup.find("meta", attrs={"name": re.compile(r"description", re.I)})
    meta["description"] = desc.get("content", "N/A").strip() if desc else "N/A"

    kw = soup.find("meta", attrs={"name": re.compile(r"keywords", re.I)})
    meta["keywords"] = kw.get("content", "N/A").strip() if kw else "N/A"

    og_title = soup.find("meta", property="og:title")
    meta["og_title"] = og_title.get("content", "N/A") if og_title else "N/A"

    og_desc = soup.find("meta", property="og:description")
    meta["og_description"] = og_desc.get("content", "N/A") if og_desc else "N/A"

    og_image = soup.find("meta", property="og:image")
    meta["og_image"] = og_image.get("content", "N/A") if og_image else "N/A"

    canonical = soup.find("link", rel="canonical")
    meta["canonical"] = canonical.get("href", "N/A") if canonical else "N/A"

    lang = soup.find("html")
    meta["language"] = lang.get("lang", "N/A") if lang else "N/A"

    meta["base_url"] = base_url
    return meta


SCRAPE_TYPES = {
    "headlines": scrape_headlines,
    "links": scrape_links,
    "images": scrape_images,
    "paragraphs": scrape_paragraphs,
    "tables": scrape_tables,
    "metadata": scrape_metadata,
}


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/scrape", methods=["POST"])
def scrape():
    data = request.get_json(silent=True) or {}
    url = data.get("url", "").strip()
    types = data.get("types", list(SCRAPE_TYPES.keys()))

    if not url:
        return jsonify({"error": "URL is required."}), 400

    url = normalize_url(url)

    parsed = urlparse(url)
    if not parsed.netloc:
        return jsonify({"error": "Invalid URL provided."}), 400

    start = time.time()
    resp, err = fetch_page(url)
    if err:
        return jsonify({"error": err}), 502

    soup = BeautifulSoup(resp.content, "lxml")

    # Remove script / style noise
    for tag in soup(["script", "style", "noscript"]):
        tag.decompose()

    base_url = f"{parsed.scheme}://{parsed.netloc}"
    results = {}

    for t in types:
        if t in SCRAPE_TYPES:
            try:
                results[t] = SCRAPE_TYPES[t](soup, base_url)
            except Exception as e:
                results[t] = {"error": str(e)}

    elapsed = round(time.time() - start, 2)

    return jsonify({
        "url": url,
        "domain": parsed.netloc,
        "status_code": resp.status_code,
        "elapsed_seconds": elapsed,
        "results": results,
    })


@app.route("/api/health")
def health():
    return jsonify({"status": "ok"})


if __name__ == "__main__":
    print("Web Scraper running at http://127.0.0.1:5000")
    app.run(debug=True, host="0.0.0.0", port=5000)

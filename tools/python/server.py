"""Serve the public static site locally without third-party dependencies."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os


PROJECT_ROOT = Path(__file__).resolve().parents[2]
PUBLIC_DIRECTORY = PROJECT_ROOT / "public"


def main():
    """Start a development-only HTTP server rooted at the public directory."""
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "5500"))
    handler = partial(SimpleHTTPRequestHandler, directory=str(PUBLIC_DIRECTORY))
    server = ThreadingHTTPServer((host, port), handler)
    print("Serving {} at http://{}:{}/".format(PUBLIC_DIRECTORY, host, port))
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping development server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()

import os

from flask import Flask, jsonify, request
from flask_cors import CORS
from werkzeug.exceptions import HTTPException, RequestEntityTooLarge
import database
from routes import api
from config import Config
from storage import initialize_storage
from mapreduce.service import mapreduce_status

app = Flask(__name__)
app.config.from_object(Config)

# Only configured browser origins may call the API with Authorization headers.
CORS(
    app,
    resources={r"/api/*": {"origins": Config.CORS_ORIGINS}},
    allow_headers=["Content-Type", "Authorization"],
    expose_headers=["Content-Disposition"],
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
)

# Initialize database tables and seed default admin/teacher/student credentials
print("Initializing SQLite database and applying migrations...")
database.init_db()
print("Database initialization complete.")

try:
    storage_status = initialize_storage()
    print(
        "Storage initialization: "
        f"{storage_status['display_name']} ({storage_status['status']})"
    )
except Exception:
    # Storage is optional; a safe unavailable status is returned through the API.
    print("Storage initialization: unavailable (configuration or service error)")

try:
    mapreduce_runtime = mapreduce_status()
    print(
        "MapReduce initialization: "
        f"{mapreduce_runtime['display_name']} ({mapreduce_runtime['effective_mode']})"
    )
except Exception:
    print("MapReduce initialization: unavailable (configuration error)")

# Register API Blueprint under /api
app.register_blueprint(api, url_prefix='/api')


@app.errorhandler(RequestEntityTooLarge)
def dataset_upload_too_large(_error):
    max_request_mb = max(
        Config.MAX_DATASET_UPLOAD_MB, Config.MAX_STORAGE_UPLOAD_MB
    )
    return jsonify({
        "success": False,
        "error": {
            "code": "FILE_TOO_LARGE",
            "message": (
                f"The upload exceeds the {max_request_mb} MB request limit."
            ),
            "details": {"max_upload_mb": max_request_mb},
        },
    }), 413


@app.errorhandler(Exception)
def safe_unexpected_error(_error):
    if isinstance(_error, HTTPException):
        return jsonify({
            "success": False,
            "error": {
                "code": _error.name.upper().replace(" ", "_"),
                "message": _error.description,
                "details": {},
            },
        }), _error.code
    if request.path.startswith('/api/'):
        # Keep browser responses safe, but retain the real exception in the
        # backend terminal so future failures are diagnosable.
        app.logger.exception("Unhandled API request failure", exc_info=_error)
        return jsonify({
            "success": False,
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "The server could not complete this request.",
                "details": {},
            },
        }), 500
    return jsonify({"status": "error", "message": "Request failed."}), 500

@app.route("/", methods=["GET"])
def home():
    return jsonify({
        "status": "success",
        "message": "EduPredict API is running. Optional storage status is available through /api/storage/status.",
        "version": "1.0.0"
    })

if __name__ == "__main__":
    app.run(
        host=os.environ.get("HOST", "127.0.0.1"),
        port=int(os.environ.get("PORT", "5000")),
        debug=Config.APP_ENV == "development",
    )

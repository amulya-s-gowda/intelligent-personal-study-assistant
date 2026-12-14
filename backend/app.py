from flask import Flask, jsonify
from flask_cors import CORS
from werkzeug.exceptions import RequestEntityTooLarge
from config import Config
from database.db import close_db, init_db
from routes.assistant import assistant_bp
from routes.documents import documents_bp
from routes.progress import progress_bp
from routes.quiz import quiz_bp
from routes.summary import summary_bp
from services.ai_service import get_ai_status


def create_app(test_config: dict | None = None) -> Flask:
    """Create and configure the Flask application."""
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    app.config["UPLOAD_FOLDER"].mkdir(parents=True, exist_ok=True)
    init_db(app.config["DATABASE_PATH"])

    CORS(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        supports_credentials=False,
    )

    app.teardown_appcontext(close_db)

    app.register_blueprint(documents_bp)
    app.register_blueprint(assistant_bp)
    app.register_blueprint(summary_bp)
    app.register_blueprint(quiz_bp)
    app.register_blueprint(progress_bp)

    @app.route("/api/health", methods=["GET"])
    def health_check():
        return jsonify({"status": "ok", "ai": get_ai_status()}), 200

    @app.errorhandler(RequestEntityTooLarge)
    def handle_file_too_large(_err):
        max_mb = app.config.get("MAX_FILE_SIZE_MB", 15)
        return jsonify({"error": f"File exceeds maximum allowed size of {max_mb} MB."}), 413

    @app.errorhandler(404)
    def handle_not_found(_err):
        return jsonify({"error": "Requested resource was not found."}), 404

    @app.errorhandler(500)
    def handle_internal_error(_err):
        return jsonify({"error": "Internal server error."}), 500

    return app


if __name__ == "__main__":
    application = create_app()
    application.run(host="0.0.0.0", port=5000, debug=True)

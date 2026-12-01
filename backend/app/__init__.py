from flask import Flask
from flask_cors import CORS


def create_app():
    app = Flask(__name__)

    CORS(app)

    from app.routes.health import health_bp
    from app.routes.schools import schools_bp
    from app.routes.villages import villages_bp
    from app.routes.taareas import taareas_bp
    from app.routes.analysis import analysis_bp
    from app.routes.simulation import simulation_bp

    app.register_blueprint(health_bp, url_prefix="/api")
    app.register_blueprint(schools_bp, url_prefix="/api")
    app.register_blueprint(villages_bp, url_prefix="/api")
    app.register_blueprint(taareas_bp, url_prefix="/api")
    app.register_blueprint(analysis_bp, url_prefix="/api")
    app.register_blueprint(simulation_bp, url_prefix="/api")

    return app
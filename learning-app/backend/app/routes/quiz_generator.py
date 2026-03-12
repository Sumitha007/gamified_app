from flask import Blueprint, request, jsonify
from app.services.rag_service import RAGService
from flask_jwt_extended import jwt_required, get_jwt_identity
from app.models.user import User

quiz_generator_bp = Blueprint('quiz_generator', __name__)
rag_service = RAGService()

@quiz_generator_bp.route('/api/generate-quiz', methods=['POST'])
@jwt_required(optional=True)
def generate_quiz():
    print("DEBUG: generate_quiz endpoint reached")
    data = request.get_json()
    user_id = get_jwt_identity()
    print(f"DEBUG: User Identity from JWT: {user_id}")
    
    # Get standard from user if logged in, otherwise use default
    standard = 8  # Default
    if user_id:
        user = User.query.get(int(user_id))
        if user and user.student_profile:
            standard = user.student_profile.grade
    else:
        standard = data.get('standard', 8)
    
    print(f"DEBUG: Using standard: {standard}")
        
    # Use the standard we determined above
    grade = standard
    subject = data.get('subject')
    chapter = data.get('chapter')
    topic = data.get('topic')
    
    print(f"DEBUG: Request Params - Grade: {grade}, Subject: {subject}, Topic: {topic}")
    
    level = data.get('level', 1)
    difficulty_map = {
        1: "EASY", 2: "EASY",
        3: "MEDIUM", 4: "MEDIUM", 5: "MEDIUM",
        6: "HARD", 7: "HARD", 8: "HARD"
    }
    target_diff = difficulty_map.get(level, "MEDIUM")
    
    if not all([subject, chapter, topic]):
        return jsonify({"error": "Missing required fields (subject, chapter, topic)"}), 400
        
    try:
        result = rag_service.generate_quiz(grade, subject, chapter, topic, target_difficulty=target_diff)
        print(f"DEBUG: RAG Result: {result.get('status') if isinstance(result, dict) else 'Generated'}")
        
        if isinstance(result, dict) and "error" in result:
            return jsonify(result), 400
            
        return jsonify(result), 200
    except Exception as e:
        print(f"DEBUG: ERROR in generate_quiz: {str(e)}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@quiz_generator_bp.route('/api/ingest-pdf', methods=['POST'])
def ingest_pdf():
    """Endpoint to trigger PDF ingestion manually (for testing/admin)."""
    data = request.get_json()
    filename = data.get('filename')
    
    if not filename:
        return jsonify({"error": "Filename is required"}), 400
        
    result = rag_service.ingest_pdf(filename)
    return jsonify(result)

@quiz_generator_bp.route('/api/generate-text', methods=['POST'])
@jwt_required(optional=True)
def generate_text():
    """Generate detailed text explanation for a topic using RAG."""
    print("DEBUG: generate_text endpoint reached")
    data = request.get_json()
    user_id = get_jwt_identity()
    print(f"DEBUG: User Identity from JWT: {user_id}")
    
    # Get parameters
    subject = data.get('subject')
    topic = data.get('topic')
    
    # Try to get standard from user profile, otherwise use default from request or Class 8
    standard = 8  # Default
    if user_id:
        user = User.query.get(int(user_id))
        if user and user.student_profile:
            standard = user.student_profile.grade
    else:
        # Allow standard to be passed in request if not logged in
        standard = data.get('standard', 8)
    
    print(f"DEBUG: Request Params - Standard: {standard}, Subject: {subject}, Topic: {topic}")
    
    if not all([subject, topic]):
        return jsonify({"error": "Missing required fields (subject, topic)"}), 400
        
    try:
        result = rag_service.generate_text_explanation(standard, subject, topic)
        print(f"DEBUG: RAG Text Generation Result: {result.get('status') if isinstance(result, dict) else 'Generated'}")
        
        if isinstance(result, dict) and "error" in result:
            return jsonify(result), 400
            
        return jsonify(result), 200
    except Exception as e:
        print(f"DEBUG: ERROR in generate_text: {str(e)}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

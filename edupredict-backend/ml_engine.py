import pickle
import numpy as np
import pandas as pd
import io

# Load the model
try:
    with open("dropout_model.pkl", "rb") as f:
        ml_model = pickle.load(f)
    print("ML Model loaded successfully into ML Engine!")
except Exception as e:
    print(f"Model Loading Error in ML Engine: {e}")
    ml_model = None

DEPARTMENTS = ["Computer Science", "Software Engineering", "Information Technology", "Data Science"]

def get_student_department(student_id):
    # Deterministic department assignment based on student_id hash
    try:
        val = sum(ord(c) for c in str(student_id))
        return DEPARTMENTS[val % len(DEPARTMENTS)]
    except:
        return DEPARTMENTS[0]

def predict_single(attendance, study_hours, prev_gpa, lms_logins):
    if ml_model is None:
        return {
            "dropout_risk": "Model Offline",
            "prediction_code": -1,
            "predicted_gpa": 0.0
        }
    
    features = np.array([[attendance, study_hours, prev_gpa, lms_logins]])
    prediction_code = int(ml_model.predict(features)[0])  # 0 = Safe, 1 = Risk
    
    dropout_risk = "High (At Risk)" if prediction_code == 1 else "Low (Safe)"
    predicted_gpa = round(
        min(
            4.0,
            prev_gpa * 1.05 if dropout_risk == "Low (Safe)" else prev_gpa * 0.85
        ),
        2
    )
    return {
        "dropout_risk": dropout_risk,
        "prediction_code": prediction_code,
        "predicted_gpa": predicted_gpa
    }

def process_batch_predictions(csv_content):
    if isinstance(csv_content, bytes):
        csv_content = csv_content.decode('utf-8')
        
    df = pd.read_csv(io.StringIO(csv_content))
    
    # Check if necessary columns exist
    required_cols = ['attendance', 'study_hours', 'prev_gpa', 'lms_logins']
    for col in required_cols:
        if col not in df.columns:
            raise ValueError(f"Missing required feature column: {col}")
            
    # Add student_id if not present
    if 'student_id' not in df.columns:
        df['student_id'] = [f'ST{1000+i}' for i in range(len(df))]
        
    results = []
    total_dropouts = 0
    
    # Pre-calculate features matrix for faster batch prediction
    X = df[required_cols].values
    if ml_model is not None:
        predictions = ml_model.predict(X)
    else:
        predictions = [0] * len(df)
        
    for i, row in df.iterrows():
        student_id = row['student_id']
        dept = get_student_department(student_id)
        
        pred_code = int(predictions[i])
        dropout_risk = "High (At Risk)" if pred_code == 1 else "Low (Safe)"
        prev_gpa_val = float(row['prev_gpa'])
        
        predicted_gpa = round(
            min(
                4.0,
                prev_gpa_val * 1.05 if dropout_risk == "Low (Safe)" else prev_gpa_val * 0.85
            ),
            2
        )
        
        if pred_code == 1:
            total_dropouts += 1
            
        results.append({
            "student_id": student_id,
            "name": f"Student {student_id}",
            "attendance": float(row['attendance']),
            "study_hours": float(row['study_hours']),
            "prev_gpa": prev_gpa_val,
            "lms_logins": int(row['lms_logins']),
            "dropout_risk": dropout_risk,
            "predicted_gpa": predicted_gpa,
            "department": dept
        })
        
    summary = {
        "total_students": len(df),
        "total_predicted_dropouts": total_dropouts,
        "dropout_rate_percentage": round((total_dropouts / len(df)) * 100, 2) if len(df) > 0 else 0.0,
        "average_attendance": round(df['attendance'].mean(), 2) if len(df) > 0 else 0.0,
        "average_gpa": round(df['prev_gpa'].mean(), 2) if len(df) > 0 else 0.0
    }
    
    return results, summary

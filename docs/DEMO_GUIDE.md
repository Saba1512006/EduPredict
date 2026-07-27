# EduPredict Aptech Practical Demo Guide (Roman Urdu)

Ye guide portal ko evaluator ke samne haath se chala kar dikhane ke liye hai.
Har page par teen baatein batayen: page ka kaam, aap ka action, aur result kis
role ko kahan nazar aata hai.

## Demo start karne se pehle

Backend:

```powershell
cd edupredict-backend
.\.venv\Scripts\Activate.ps1
python main.py
```

Frontend:

```powershell
cd edupredict-frontend
npm run dev
```

Browser mein `http://localhost:3000` kholen. Academic sample data synthetic hai.

Is build mein **Local Demo Storage** aur **Local MapReduce Simulation** disabled
hain. Storage demo se pehle genuine NameNode, DataNode aur WebHDFS running hon.
MapReduce demo ke liye Hadoop executable aur Streaming JAR bhi configured hon.
Service available na ho to portal imandari se **HDFS Unavailable** ya
**MapReduce Unavailable** dikhata hai; isay successful Hadoop demo na kahen.

## Roles ka seedha matlab

- **Administrator:** users, ingestion, storage, processing, models, predictions,
  alerts aur support requests manage karta hai.
- **Analyst:** datasets, Hadoop jobs, model training aur batch predictions
  chalata hai; user accounts manage nahi karta.
- **Teacher:** assigned students ki attendance, performance aur risk dekhta hai.
- **Student:** sirf apna record, prediction, notifications aur tickets dekhta hai.

Frontend role ke mutabiq menus dikhata hai, lekin security backend enforce karta
hai. Sirf URL badal kar unauthorized data access nahi ho sakta.

## Administrator practical flow

### 1. Dashboard

**Kaam:** Database aur services ki current summary.

Admin login karen aur **Refresh recorded facts** dabayen. Batayen ke counts
backend/database se aate hain. HDFS unavailable hone par database dashboard
crash nahi hota; optional service ka honest status dikhayi deta hai.

### 2. Users

**Kaam:** Single Teacher, Student ya Analyst account create, edit, deactivate aur
reactivate karna.

1. **Users** kholen aur role tab select karen.
2. **Add Student** se name, email, password, student ID, department aur semester
   enter karke save karen.
3. Edit karke profile update dikhayen.
4. Deactivate karen aur samjhayen ke login block hota hai, history delete nahi.
5. Reactivate karke account dobara enable karen.

Naya student automatically kisi teacher ko assign nahi hota. Teacher demo mein
existing assigned synthetic students use karen.

### 3. Data Ingestion

**Kaam:** Educational CSV validate, preview aur confirm karke persist karna.

1. **Data Ingestion** kholen.
2. `samples/synthetic_educational_ingestion.csv` select karen.
3. Validate karen aur total, valid, invalid, duplicate aur conflict counts
   dikhayen.
4. Preview aur rejected reasons inspect karen.
5. Confirm Ingestion karen.
6. Dataset/job history reload karke persistence dikhayen.

Valid rows transaction ke andar database mein save hoti hain. Invalid rows CSV
download mein milti hain. Validation akelay student records persist nahi karti.

### 4. Storage

**Kaam:** Dataset ke raw, validated, rejected aur metadata artifacts genuine
HDFS mein dekhna.

1. NameNode aur DataNode start hon.
2. **Storage** kholen aur **Retry health check** dabayen.
3. **HDFS Connected** sirf successful WebHDFS request ke baad dikhayen.
4. `/edupredict` directories browse karen; upload/download/checksum action
   backend ke real response par chalta hai.

**HDFS Unavailable** ka matlab API/database band nahi. Matlab configured
WebHDFS endpoint se real response nahi mila. Hadoop start/configure karke retry
karen. Fake DataNode count, replication, capacity ya uptime show nahi hota.

Purana dataset sirf local fallback mein stored ho to woh HDFS artifact nahi.
HDFS connected hone ke baad dataset history se **Retry Storage** aur original
checksum-matching CSV use karke real HDFS mein store karen.

### 5. MapReduce

**Kaam:** Validated HDFS CSV se engagement/risk metrics student ID ke hisab se
aggregate karna.

1. HDFS artifact wala dataset select karen.
2. Execution mode **Genuine Hadoop Streaming only** verify karen.
3. Job create karen.
4. Queued, running aur completed lifecycle dikhayen.
5. Output preview mein average attendance, assignment completion, LMS activity,
   engagement, failed subjects aur score dikhayen.

Completed status tabhi valid hai jab genuine Hadoop Streaming command chale aur
output HDFS se read ho. Hadoop executable/JAR missing ho to job unavailable ya
failed rahegi; local simulation is build mein disabled hai.

### 6. Model Training

Dataset, target aur features select karke train karen. Real accuracy, precision,
recall, F1, confusion matrix aur feature importance dikhayen. Saved model
checksum/version ke sath persist hota hai; active model predictions mein use
hota hai.

### 7. Predictions and Risk Alerts

Valid student ya dataset select karke prediction run karen. Probability, risk
level, model version aur decision-support disclaimer dikhayen. Prediction
database mein persist hoti hai aur threshold cross hone par duplicate-suppressed
alert ban sakta hai.

### 8. Support Inbox

Student ka ticket submit karne ke baad Admin **Support Inbox** khole. Ticket ko
Open se In Progress aur Resolved kare. Student reload/login ke baad updated
status apni support history mein dekhta hai.

## Student practical flow

1. Dashboard: sirf linked personal data.
2. Academic Record: recorded marks/GPA; missing value ko **Not recorded**.
3. Attendance: sirf personal attendance.
4. Risk and Prediction: active saved model ka personal result aur disclaimer.
5. Notifications: sirf apne persisted alerts.
6. Support: subject, 10+ character description aur priority ke sath ticket
   submit; ticket number aur history dikhayen.

Ye Student -> Backend Database -> Administrator -> Student complete loop hai.

## Teacher practical flow

1. Dashboard: assigned students aur relevant alerts.
2. My Students: authorized roster.
3. Attendance: assigned class/student ka attendance update.
4. Student Performance: authorized academic record.
5. Risk Alerts: assigned students ki model warning aur human intervention.

HDFS/MapReduce unavailable hone se teacher ki existing attendance, gradebook aur
saved predictions band nahi hotin. Sirf naya upstream processing/model refresh
delay hota hai.

## Analyst practical flow

1. Dashboard aur dataset quality.
2. CSV validation/confirmation.
3. Genuine HDFS status/artifacts.
4. Genuine Hadoop Streaming aggregation.
5. Model training aur real metrics.
6. Batch predictions aur CSV export.

Analyst users create/deactivate nahi kar sakta.

## Recommended evaluation sequence

1. Public landing aur roles.
2. Admin dashboard refresh.
3. User create/edit/deactivate/reactivate.
4. CSV validate/preview/confirm/history.
5. Genuine HDFS Connected check aur artifact browse.
6. Genuine Hadoop Streaming job/output.
7. Model metrics/version.
8. Prediction/history/alert.
9. Student personal pages aur support ticket.
10. Admin support resolution.
11. Teacher assigned student/attendance/risk.
12. End par batayen: HDFS/Hadoop success sirf real service response ke baad
    dikhaya jata hai; service band ho to honest unavailable status baqi database
    features ko crash nahi karta.

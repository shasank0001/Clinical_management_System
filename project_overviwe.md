# Clinical Management System – Project Overview

**🎯 ****Goal**

**A simple, single-clinic web application designed to manage patient registration, streamline doctor queues, and provide a real-time clinic display. The system aims to improve the Outpatient Department (OPD) flow by clearly showing which patients are currently being attended to, who is next in line, and maintaining basic operational reports for administrative oversight.**

**👥 ****User Roles & Permissions**

**The system defines three distinct user roles with specific permissions:**

### 1. Admin

* **Doctor Management:** Approve new doctor accounts, and edit or remove existing doctor profiles.
* **Reporting:** Access and view reports on patient visits (daily, weekly, monthly).
* **Data Export:** Export reports in CSV or Excel format for analysis and record-keeping.

### 2. Doctor

* **Secure Access:** Log in with an individual account that requires Admin approval.
* **Queue Management:** View the full queue of patients assigned specifically to them.
* **Status Updates:** Mark patients as "Done" or "No-show" to update the queue.
* **Availability Control:** Set their status to **Available** or  **Unavailable** **. The queue automatically pauses when the status is set to Unavailable.**

### 3. Reception / OPD Staff

* **Secure Access:** Log in with an individual account that requires Admin approval.
* **Patient Registration:** Register new patients by entering their Name, Phone Number, Age, and Address.
* **Token Generation:** The system automatically generates a unique queue token number upon registration.
* **Doctor Assignment:**
  * **Manual:** Choose a specific doctor for the patient.
  * **Automatic:** Auto-assign the patient to the doctor with the shortest queue.

**📅 ****Appointment Flow**

1. **Walk-In:** A patient arrives at the clinic.
2. **Registration:** The OPD staff registers the patient's details into the system.
3. **Token Generation:** A unique token number is generated and assigned to the patient.
4. **Assignment:** The patient is assigned to a doctor, either manually by the staff or automatically to the doctor with the least busy queue.
5. **Consultation:** The doctor consults their dashboard to see the patient queue and calls the next patient.
6. **Completion:** After the consultation, the doctor marks the patient's status as "Done."
7. **Queue Update:** The patient is removed from the active queue, and the clinic display screen updates in real-time.

**🩺 ****Doctor Dashboard**

**The Doctor Dashboard is the primary interface for managing patient flow.**

* **Queue View:** Displays the entire list of patients assigned to the doctor for the day.
* **Patient Actions:** Provides simple buttons for each patient to be marked as **Done** or  **No-show** **.**
* **Status Control:** Allows the doctor to toggle their availability between **Available** and  **Unavailable** **.**

**🖥️ ****Clinic Display (Waiting Area Screen)**

**A public-facing screen designed for the waiting area to keep patients informed.**

* **Doctor Listings:** Shows all available doctors in the clinic.
* **Real-Time Status (per doctor):**
  * **Current Patient:** Displays the token number of the patient currently being seen.
  * **Next Patient:** Shows the token number of the next patient in the queue.
* **Auto-Refresh:** The display updates automatically in real-time as doctors update patient statuses.
* **Announcements:** Can trigger a brief visual or audible announcement when a doctor completes a consultation to call the next patient.

**📊 ****Reports & Analytics**

**The system provides basic reporting features for the Admin.**

* **Doctor-Specific Reports:**
  * **Total number of patients seen per day.**
  * **A detailed list of patients (name, phone, address).**
* **Filtering Options:** Reports can be filtered by  **Daily** **, ** **Weekly** **, and ****Monthly** views.
* **Export Functionality:** All reports can be exported to **CSV/Excel** for offline analysis.

**⚙️ ****Technical Scope**

* **Frontend:** React.js
* **Backend:** FastAPI (Python)
* **Database:** SQLite (chosen for its lightweight nature, suitable for a single-clinic setup)
* **Authentication:** Individual user accounts with an approval workflow for Doctors and OPD Staff managed by the Admin.
* **Deployment:** The application can be run on a local server within the clinic or hosted on a cloud platform.

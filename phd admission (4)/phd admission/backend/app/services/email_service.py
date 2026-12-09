import smtplib
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.mime.base import MIMEBase
from email import encoders
from app.config import settings

logger = logging.getLogger("phd_admission")


def _send_email_smtp(msg, to_email: str) -> bool:
    """Send email via SMTP. Returns True on success, False on failure."""
    if not settings.SMTP_HOST or not settings.SMTP_USERNAME:
        logger.info(f"[DEV / DEMO MODE] SMTP credentials omitted. Simulated Email to {to_email}:\n{msg.as_string()}")
        return True

    try:
        server = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT)
        server.starttls()
        server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
        server.send_message(msg)
        server.quit()
        logger.info(f"Email sent successfully to {to_email}")
        return True
    except Exception as e:
        logger.error(f"Failed to send email to {to_email}: {e}")
        return False


def send_application_confirmation_email(
    to_email: str,
    applicant_name: str,
    application_id: str,
    department_name: str,
    transaction_id: str,
    payment_reference: str,
    payment_status: str = "SUCCESSFUL"
) -> bool:
    """
    Sends confirmation email for PhD application submission.
    Falls back gracefully to logging if SMTP is unconfigured in development.
    """
    subject = "PhD Application Submitted Successfully - PTU Directorate of Research"
    body = f"""Dear {applicant_name},

Your PhD application for {department_name} at Puducherry Technological University has been successfully submitted.

--------------------------------------------------
APPLICATION CONFIRMATION DETAILS
--------------------------------------------------
Applicant Name       : {applicant_name}
Application ID       : {application_id}
Department Applied   : {department_name}
Application Status   : SUBMITTED
Payment Status       : {payment_status}
Transaction ID       : {transaction_id}
Payment Reference No : {payment_reference}
--------------------------------------------------

You can download your payment receipt directly from your PhD Applicant Portal dashboard.

Best regards,
Directorate of Academic Research
Puducherry Technological University
Puducherry - 605014
"""

    msg = MIMEMultipart()
    msg['From'] = settings.SMTP_FROM
    msg['To'] = to_email
    msg['Subject'] = subject
    msg.attach(MIMEText(body, 'plain'))

    return _send_email_smtp(msg, to_email)


def send_payment_success_email(
    to_email: str,
    applicant_name: str,
    application_id: str,
    department_application_id: str,
    department_name: str,
    payment_method: str,
    amount: float,
    transaction_id: str,
    payment_reference: str,
    payment_date: str,
    pdf_attachment: bytes = None,
    pdf_filename: str = None
) -> bool:
    """
    Sends Payment Successful email to the student with the fee receipt PDF attached.
    Falls back gracefully if SMTP is unconfigured or delivery fails.
    Never raises exceptions — returns False on failure so payment is unaffected.
    """
    subject = "PhD Department Application Fee Payment Successful - PTU Directorate of Research"
    body = f"""Dear {applicant_name},

Your PhD department application fee payment has been successfully processed.

--------------------------------------------------
PAYMENT SUCCESSFUL DETAILS
--------------------------------------------------
Applicant Name       : {applicant_name}
Applicant ID         : {application_id}
Department Applied   : {department_name}
Department App ID    : {department_application_id}
Payment Status       : Payment Successful / PAID
Payment Method       : {payment_method}
Amount Paid          : Rs. {amount:,.2f}
Transaction ID       : {transaction_id}
Payment Reference No : {payment_reference}
Payment Date         : {payment_date}
--------------------------------------------------

The department application fee was successfully paid for your PhD application.
Your fee receipt PDF is attached to this email. You can also download the receipt
from your PhD Applicant Portal dashboard at any time.

Best regards,
Directorate of Academic Research
Puducherry Technological University
Puducherry - 605014
"""

    msg = MIMEMultipart()
    msg['From'] = settings.SMTP_FROM
    msg['To'] = to_email
    msg['Subject'] = subject
    msg.attach(MIMEText(body, 'plain'))

    # Attach receipt PDF if provided
    if pdf_attachment and pdf_filename:
        part = MIMEBase('application', 'octet-stream')
        part.set_payload(pdf_attachment)
        encoders.encode_base64(part)
        part.add_header(
            'Content-Disposition',
            f'attachment; filename="{pdf_filename}"'
        )
        msg.attach(part)

    return _send_email_smtp(msg, to_email)

// Generated from the Apps Script EmailTemplates.gs defaults.
export const EMAIL_TEMPLATE_COMMON = {
  "enabled": true,
  "cc": "",
  "bcc": "",
  "headerColor": "#ff5900",
  "signatureName": "Egypt Training",
  "signatureTitle": "Outsource Training Team",
  "buttonLabel": "Open Vendor Training Team Portal"
};

export const EMAIL_TEMPLATE_DEFS = {
  "demoRequest": {
    "label": "Demo request confirmation",
    "description": "Sent to the requester right after a Demo Request is submitted (and on \"Resend email\").",
    "placeholders": [
      "site",
      "candidateEmail",
      "currentLob",
      "demoLob",
      "requestedDate",
      "batchStart"
    ],
    "subject": "Demo Request Received - {{site}}",
    "title": "Demo Request Received",
    "lead": "Thank you for filling out the form. We have received your request and will send you a confirmation email with the scheduled time shortly.",
    "extra": ""
  },
  "material": {
    "label": "Material submission confirmation",
    "description": "Sent to the submitter after a Material Submission.",
    "placeholders": [
      "site",
      "title",
      "materialType",
      "lob"
    ],
    "subject": "Material Submission Received - {{title}}",
    "title": "Material Submission Received",
    "lead": "Thank you. Your material has been received and will be reviewed by the training team.",
    "extra": ""
  },
  "activities": {
    "label": "Trainer's activity confirmation",
    "description": "Sent to the submitter after a Trainer's Activity is logged.",
    "placeholders": [
      "site",
      "lob",
      "meetingType",
      "agentName",
      "trainerEmail"
    ],
    "subject": "Trainer's Activity Logged - {{meetingType}} - {{site}}",
    "title": "Trainer's Activity Logged",
    "lead": "Your trainer activity has been recorded successfully.",
    "extra": ""
  },
  "reminder": {
    "label": "Manager reminder",
    "description": "Sent when someone uses Remind on the Progress report, listing a manager's pending trainers.",
    "placeholders": ["managerName", "monthLabel", "pendingCount", "deadlineLabel"],
    "subject": "Reminder: complete your TOFs & coaching - {{monthLabel}}",
    "title": "Evaluation Reminder - {{monthLabel}}",
    "lead": "Hi {{managerName}}, this is a reminder to complete your trainer evaluations and coaching for {{monthLabel}}. You still have {{pendingCount}} trainer(s) pending ({{deadlineLabel}}):",
    "extra": ""
  },
  "materialApproved": {
    "label": "Material approved",
    "description": "Sent when a reviewer approves a material and chooses \"Approve & send email\".",
    "placeholders": [
      "title",
      "materialType",
      "comment"
    ],
    "subject": "Material Approved - {{title}}",
    "title": "Material Approved",
    "lead": "Good news! Your submitted material has been reviewed and approved by the training team.",
    "extra": ""
  },
  "invitation": {
    "label": "Portal invitation",
    "description": "Sent from User Management (envelope button) and when a new user is provisioned.",
    "placeholders": [
      "name",
      "email",
      "initialPassword"
    ],
    "subject": "Invitation: Vendor Training Team Portal",
    "title": "You’re invited to the Vendor Training Team Portal",
    "lead": "This message invites you to the Training Portal. If this is your first sign-in, use the one-time initial password below and choose a new password immediately. Otherwise, sign in with your existing password or use Forgot password.",
    "extra": "Sign-in details: {{initialPassword}}"
  },
  "passwordReset": {
    "label": "Forgot password (self-service)",
    "description": "Sent when someone uses \"Forgot password?\" on the sign-in screen.",
    "placeholders": [
      "name",
      "email"
    ],
    "subject": "Your one-time Training Portal password",
    "title": "Your one-time Training Portal password",
    "lead": "A password reset was requested for your Training Portal account.",
    "extra": "Sign in with your email and this password, then choose a new password.\n\nIf you did not request this, you can ignore this message."
  },
  "adminReset": {
    "label": "Password reset by admin",
    "description": "Sent when an admin presses the reset-password button next to a user.",
    "placeholders": [
      "name",
      "email"
    ],
    "subject": "Your one-time Training Portal password",
    "title": "Your one-time Training Portal password",
    "lead": "An administrator reset your Training Portal password.",
    "extra": "Sign in with your email and this password, then choose a new password."
  },
  "feedback": {
    "label": "TOF feedback email",
    "description": "Subject and default Cc for the \"Send Feedback Email\" on an evaluation. The message body is still composed per evaluation.",
    "placeholders": [
      "trainerName",
      "date"
    ],
    "subject": "TOF Feedback {{trainerName}} - {{date}}",
    "title": "Training Feedback",
    "lead": "",
    "extra": "",
    "subjectCcOnly": true
  }
};

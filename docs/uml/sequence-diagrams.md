```markdown
# El warcha — Sequence Diagrams

## Flow 1: Project Invitation & Acceptance

```mermaid
sequenceDiagram
    autonumber
    actor Leader
    participant Client as React Frontend
    participant API as Express API
    participant DB as MySQL
    actor Invitee as Invited User

    Leader->>Client: Click "Invite Member" (email or link)
    Client->>API: POST /api/projects/:projectId/invitations
    API->>DB: Verify Leader role in project_members
    API->>DB: Insert invitation (unique token, PENDING)
    API-->>Client: 201 Created (token + invite_url)

    Leader-->>Invitee: Share invite link / Email sent
    Invitee->>Client: Open invite_url
    Client->>API: GET /api/invitations/:token
    API->>DB: Fetch invitation & project info
    API-->>Client: 200 OK (project title, role, status)

    Invitee->>Client: Click "Accept Invitation"
    Client->>API: POST /api/invitations/:token/accept
    API->>DB: Validate token is PENDING & not expired
    API->>DB: Insert into project_members (role)
    API->>DB: Update invitation status = ACCEPTED
    API->>DB: Insert notification for Leader
    API-->>Client: 200 OK (Joined project)



##Flow 2: Task Submission & Leader Validation
sequenceDiagram
    autonumber
    actor Member as Assigned Member
    participant Client as React Frontend
    participant API as Express API
    participant DB as MySQL
    actor Leader as Project Leader

    Member->>Client: Upload file / add link & comment
    Client->>API: POST /api/tasks/:id/submissions (multipart/form-data)
    API->>DB: Verify user is task assignee
    API->>DB: Insert submission (status = PENDING)
    API->>DB: Update task status = SUBMITTED
    API->>DB: Insert notification for Project Leader
    API-->>Client: 201 Created

    Leader->>Client: Open pending submission & review
    Client->>API: POST /api/submissions/:id/review (decision, review_comment)
    API->>DB: Verify user is project LEADER

    alt Decision == ACCEPTED
        API->>DB: Update submission (status = ACCEPTED, reviewed_by, reviewed_at)
        API->>DB: Update task status = COMPLETED
        API->>DB: Insert audit_log & notification (SUBMISSION_ACCEPTED)
        API->>DB: Recalculate Mini-Project & Project progress
        API-->>Client: 200 OK (Updated task + new progress %)
    else Decision == REJECTED
        API->>DB: Validate review_comment is present
        API->>DB: Update submission (status = REJECTED, review_comment)
        API->>DB: Revert task status = IN_PROGRESS
        API->>DB: Insert audit_log & notification (SUBMISSION_REJECTED)
        API-->>Client: 200 OK (Rejection saved, task reopened)
    end

```markdown
# El warcha — Class Diagram

```mermaid
classDiagram
    class User {
        +int id
        +string full_name
        +string email
        +string password_hash
        +string avatar_url
        +enum preferred_language
        +datetime gdpr_consent_at
        +register()
        +login()
        +updateProfile()
    }

    class Project {
        +int id
        +string title
        +string description
        +enum status
        +datetime deadline
        +calculateProgress() float
    }

    class ProjectMember {
        +int id
        +enum role
        +datetime joined_at
    }

    class Invitation {
        +int id
        +string email
        +string token
        +enum role
        +enum status
        +datetime expires_at
        +accept()
        +decline()
    }

    class MiniProject {
        +int id
        +string title
        +string description
        +datetime deadline
        +calculateProgress() float
    }

    class Task {
        +int id
        +string title
        +string description
        +enum status
        +enum priority
        +datetime deadline
        +updateStatus()
        +reassign()
    }

    class Submission {
        +int id
        +string comment
        +string link_url
        +string file_path
        +enum status
        +string review_comment
        +datetime reviewed_at
        +accept()
        +reject()
    }

    class Notification {
        +int id
        +enum type
        +string title
        +string message
        +bool is_read
        +markAsRead()
    }

    class AuditLog {
        +bigint id
        +string action
        +string entity_type
        +int entity_id
        +json details
        +string ip_address
    }

    User "1" --> "0..*" Project : creates
    User "1" --> "0..*" ProjectMember : participates via
    Project "1" *-- "1..*" ProjectMember : has members
    Project "1" *-- "0..*" Invitation : issues
    User "1" --> "0..*" Invitation : sends
    Project "1" *-- "0..*" MiniProject : divided into
    Project "1" *-- "0..*" Task : owns
    MiniProject "0..1" o-- "0..*" Task : groups
    User "1" --> "0..*" Task : assigned to
    Task "1" *-- "0..*" Submission : receives
    User "1" --> "0..*" Submission : submits
    User "0..1" --> "0..*" Submission : reviews
    User "1" --> "0..*" Notification : receives
    User "0..1" --> "0..*" AuditLog : triggers
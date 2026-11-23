# El warcha — Use Case Diagram

```mermaid
flowchart LR
    Visitor["Visitor"]
    User["Authenticated User"]
    Member["Project Member"]
    Leader["Project Leader"]

    User -.->|extends| Visitor
    Member -.->|role in project| User
    Leader -.->|inherits| Member

    subgraph System["El warcha Web Platform"]
        UC1(["Register & Login"])
        UC2(["Manage Profile & Language FR/EN"])
        UC3(["Create Project"])
        UC4(["View Dashboard & Notifications"])
        UC5(["Accept / Decline Invitation"])
        UC6(["View Project, Mini-Projects & Progress"])
        UC7(["Update Own Task Status"])
        UC8(["Submit Work: Comment / Link / File"])
        UC9(["Manage Project & Member Roles"])
        UC10(["Invite Members by Email or Link"])
        UC11(["Create & Manage Mini-Projects"])
        UC12(["Create, Assign & Reassign Tasks"])
        UC13(["Accept or Reject Submissions"])
    end

    Visitor --> UC1

    User --> UC2
    User --> UC3
    User --> UC4
    User --> UC5

    Member --> UC6
    Member --> UC7
    Member --> UC8

    Leader --> UC9
    Leader --> UC10
    Leader --> UC11
    Leader --> UC12
    Leader --> UC13
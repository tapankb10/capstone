# Data Model

Derived manually from the wireframes (home/login, catalogue, basket, payment, confirmation). The executable
definition is [`backend/db/schema.sql`](../backend/db/schema.sql) (PostgreSQL). Money is stored as integer cents.

```mermaid
erDiagram
    USERS ||--o{ ADDRESSES : has
    USERS ||--o{ CART_ITEMS : "has in basket"
    USERS ||--o{ ORDERS : places
    USERS ||--o{ GIFT_POINT_TRANSACTIONS : earns
    CATEGORIES ||--o{ BOOKS : groups
    BRANDS ||--o{ BOOKS : publishes
    BOOKS ||--o{ CART_ITEMS : "is in"
    BOOKS ||--o{ ORDER_ITEMS : "is bought as"
    ORDERS ||--|{ ORDER_ITEMS : contains
    ORDERS ||--|| PAYMENTS : "is paid by"
    ORDERS ||--o{ GIFT_POINT_TRANSACTIONS : triggers

    USERS {
        int id PK
        string email UK
        string password_hash "bcrypt"
        string full_name
        int gift_points "CHECK >= 0"
    }
    CATEGORIES { int id PK  string name UK  string description }
    BRANDS { int id PK  string name UK }
    BOOKS {
        int id PK
        string title
        string author
        string isbn UK
        int price_cents
        int stock "CHECK >= 0"
        int delivery_days "drives tentative delivery date"
        int category_id FK
        int brand_id FK
    }
    CART_ITEMS { int user_id PK,FK  int book_id PK,FK  int quantity }
    ADDRESSES { int id PK  int user_id FK  string label  string line1  string city  string postal_code }
    ORDERS {
        int id PK
        int user_id FK
        string status "PLACED | CANCELLED"
        string shipping_address "snapshot"
        int subtotal_cents
        int points_redeemed
        int discount_cents
        int total_cents
        int points_earned
        date estimated_delivery
        timestamptz created_at "48h cancel window starts here"
        timestamptz cancelled_at
    }
    ORDER_ITEMS { int id PK  int order_id FK  int book_id FK  string title "snapshot"  int unit_price_cents "snapshot"  int quantity }
    PAYMENTS { int id PK  int order_id UK,FK  string method "CARD|UPI|NET_BANKING|GIFT_POINTS"  string status "SUCCESS|REFUNDED"  int amount_cents  string transaction_ref UK }
    GIFT_POINT_TRANSACTIONS { int id PK  int user_id FK  int order_id FK  int points  string reason "EARNED|REDEEMED|REFUNDED|EARNED_REVERSED" }
```

## Wireframe to model mapping

| Wireframe feature | Tables / fields |
|---|---|
| Login, user authentication | `users` (bcrypt hash, session via signed cookie) |
| Select category / browse brands | `categories`, `brands`, `books.category_id`, `books.brand_id` |
| Product tagged with tentative delivery date | `books.delivery_days` (date = today + days) |
| Related products | Same `category_id` / `brand_id` (computed) |
| Add to basket | `cart_items` |
| Recommendations from order history | `orders` + `order_items` -> categories of past books |
| Order history + Buy it again | `orders`, `order_items` (title and price snapshots) |
| Select delivery address | `addresses`; snapshot copied to `orders.shipping_address` |
| Payment option, confirmation | `payments` (simulated, no card data stored) |
| Redeem gift points | `users.gift_points`, `orders.points_redeemed`, `gift_point_transactions` |
| Cancel within 48 hrs | `orders.created_at`, `status`, `cancelled_at`; `payments.status=REFUNDED` |

## Business rules

* 1 gift point = 1 cent; 1 point is earned per whole currency unit paid.
* Checkout is one transaction: conditional `UPDATE ... WHERE stock >= n` / `gift_points >= n` prevents overselling and overspending.
* Cancel (only `PLACED`, only within 48 h): refund payment, restore stock, return redeemed points, reverse earned points (never below zero).
* Orders keep title and price snapshots so history is unaffected by later catalogue changes.

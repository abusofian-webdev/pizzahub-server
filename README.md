# PizzaHub Server

Backend REST API server for **PizzaHub**, built with **Node.js**, **Express.js (ESM)**, and **MongoDB**, designed to serve the `pizzahub-client` Next.js frontend.

## Features

- **Authentication & Authorization**: Session handling with **Better Auth** and role/session protection middleware (`src/config/auth.js`, `src/middleware/authMiddleware.js`).
- **Products Management**: Product listing, filtering, pagination, and CRUD endpoints (`/api/products`).
- **Orders & Admin**: Order processing (`/api/orders`) and administrative routes (`/api/admin`).
- **Stripe Payments**: Checkout session creation and payment verification (`/api/stripe`).
- **Image Uploads**: Multipart file handling via **Multer** and image hosting via **ImgBB** (`/api/upload`).
- **Health & User Check**: Database connectivity check (`/api/health`) and authenticated user info (`/api/me`).

## Project Structure

```text
pizzahub-server/
├── src/
│   ├── config/
│   │   ├── auth.js
│   │   └── db.js
│   ├── middleware/
│   │   └── authMiddleware.js
│   ├── routes/
│   │   ├── adminRoutes.js
│   │   ├── orderRoutes.js
│   │   ├── productRoutes.js
│   │   ├── stripeRoutes.js
│   │   └── uploadRoutes.js
│   └── server.js
├── .env
├── .gitignore
├── package.json
└── README.md
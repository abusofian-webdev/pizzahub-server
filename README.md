# PizzaHub Server

Backend REST API server for **PizzaHub**, built with **Node.js**, **Express.js (ESM)**, and **MongoDB**, designed to serve the `pizzahub-client` Next.js frontend.

## Features

- **Authentication & Authorization**: Session handling with **Better Auth** and role/session protection middleware.
- **Products Management**: Product listing, filtering, pagination, and CRUD operations.
- **Orders & Admin**: Order processing and administrative management.
- **Stripe Payments**: Checkout session creation and payment verification.
- **Image Uploads**: Multipart file handling via **Multer** and image hosting via **ImgBB**.
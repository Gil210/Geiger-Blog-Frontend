# Geigerblog Frontend

A responsive, vanilla HTML, CSS, and JavaScript web application for reading, publishing, and discussing stories on **Geigerblog**. It connects independently to the [Geigerblog REST API](https://blog-api-41w6.onrender.com) (`https://blog-api-41w6.onrender.com`).

## Live Links

- **Live Frontend:** `https://geiger-blog.onrender.com/`
- **Backend API:**  `https://blog-api-41w6.onrender.com`
- **API Documentation (Swagger UI):** `https://blog-api-41w6.onrender.com/api-docs`

## Features

- **Editorial Reading & Search:** Featured Editor's Pick showcase, story grid, full article modal view, and instant client-side search across titles, content, and authors.
- **Role-Based Authentication:** Reader and Author registration (with invite-code verification for authors), JWT session persistence, profile updates, password changes, and account deletion.
- **Author Story Management:** Create, edit, and delete blog posts with optional Cloudinary cover image uploads and image removal.
- **Interactive Comments:** Read, post, and delete comments on stories with role- and ownership-based moderation controls.

## Tech Stack

- **Frontend:** Vanilla HTML5, CSS3, ES6+ JavaScript (`fetch` API)
- **Local Static Server:** Node.js (`server.js`)
- **Backend & Storage:** Node.js, Express, MongoDB Atlas, Cloudinary (hosted on Render)

## Project Structure

```text
Geiger Blog/
├── index.html      # Semantic layout, modals (auth, account, article, composer)
├── styles.css      # Responsive styling and editorial theme
├── app.js          # State management, API client, rendering, and UI interactions
├── server.js       # Lightweight local static server
├──.gitignore       # Ignoring Secret Variables
├── package.json    # Project metadata and start script
└── README.md       # Project documentation
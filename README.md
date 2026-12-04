# Geiger Blog

A React frontend for reading, publishing, and discussing stories on Geigerblog. It connects to the Geigerblog REST API at `https://blog-api-41w6.onrender.com`.

## Run locally

```sh
npm install
npm run start
```

Create a production build with `npm run build`; preview it with `npm run preview`.

Set `VITE_API_URL` in the environment to use a different API host. The default is the hosted Geigerblog API.

## API routes used

| Feature | Method and route |
| --- | --- |
| List stories | `GET /api/posts` |
| Read a story | `GET /api/posts/:postId` |
| Publish a story | `POST /api/posts` |
| Edit a story | `PUT /api/posts/:postId` |
| Delete a story | `DELETE /api/posts/:postId` |
| List comments | `GET /api/posts/:postId/comments` |
| Add a comment | `POST /api/posts/:postId/comments` |
| Delete a comment | `DELETE /api/posts/:postId/comments/:commentId` |
| Register | `POST /api/auth/register` |
| Sign in | `POST /api/auth/login` |
| Current account | `GET /api/auth/me` |
| Delete account | `DELETE /api/auth/me` |
| Update profile | `PATCH /api/auth/profile` |
| Change password | `PATCH /api/auth/password` |

Authenticated requests include the stored bearer token. Story cover images use multipart form data; publishing and editing support up to 10 files (5 MB each) under the repeated `coverImages` field. Editing without new files preserves existing covers, while selecting new files replaces the cover set.

## Stack

- React 18 and Vite
- Responsive CSS
- Geigerblog REST API and hosted media storage

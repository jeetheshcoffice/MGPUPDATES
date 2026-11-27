# Manjeshwar Grama Panchayath – React + MongoDB Announcement Portal

A responsive public announcement feed and private publisher dashboard.

## Features

- React 18 single-page public feed; no “Read more”, no post-detail popups.
- Exactly 15 published posts per page with numbered pagination.
- Modern announcement cards with category, full post text and publication date/time.
- Per-post WhatsApp share, Facebook share and Download JPG actions.
- JPG/PNG/WEBP images and PDF documents stored in MongoDB GridFS.
- Multiple image/PDF attachments per post (free-tier build: up to 3 files, 5 MB each).
- Private staff login, create/edit/draft/publish/delete.
- Server-side sessions stored in MongoDB, bcrypt password hash, login rate limit, Helmet headers, upload MIME and file-signature checks.
- Event date/time and venue fields.

## Stack

- Frontend: React 18 + Vite
- Backend: Node.js + Express
- Database: MongoDB with Mongoose
- Binary files: MongoDB GridFS (`portalFiles.files` and `portalFiles.chunks`)
- Sessions: MongoDB collection `portalSessions`

**Important:** This is not a static HTML-only deployment. Host it on a Node.js-capable service and use MongoDB Atlas or your own MongoDB server. If your existing shared hosting supports only PHP/static files, it cannot run this Node backend directly.

## Local setup

1. Install Node.js 20 LTS or newer.
2. Create a MongoDB database (MongoDB Atlas is suitable). Allow the application server IP in Atlas Network Access and create a database user.
3. Copy `.env.example` to `.env`.
4. Set `MONGODB_URI` and a long random `SESSION_SECRET`.
5. Create an administrator password hash:
   ```bash
   npm install
   npm run hash-password -- "YourStrongPasswordAtLeast12"
   ```
   Copy the generated hash into `ADMIN_PASSWORD_HASH` in `.env`. Set `ADMIN_USERNAME`.
6. Start development:
   ```bash
   npm run dev
   ```
   Vite usually runs at `http://localhost:5173`; Express API runs at `http://localhost:5000`.

## Production deployment

1. Set environment variables on the Node hosting service:
   - `MONGODB_URI`
   - `SESSION_SECRET` (long, random and private)
   - `ADMIN_USERNAME`
   - `ADMIN_PASSWORD_HASH`
   - `NODE_ENV=production`
   - `PUBLIC_BASE_URL=https://your-domain.example`
2. Build and start:
   ```bash
   npm install
   npm run build
   npm start
   ```
3. Point your domain to the Node service and enable HTTPS.
4. Use the public root URL for visitors. Staff use the **Staff login** button at the top of the same page.

## MongoDB file storage

Uploaded image and PDF binary contents are written to GridFS, not to a local uploads directory. Post records store file ObjectIds, filename, MIME type, size and kind. Deleting an attachment from an edited post or deleting the post also deletes its GridFS file.

## Share and JPG behaviour

- WhatsApp opens a prefilled message with the post text and page URL.
- Facebook opens a per-post share URL (`/share/:id`) with server-rendered Open Graph title, description and first image for link previews. Facebook decides final preview rendering and does not automatically publish to the Panchayat Page.
- Download JPG renders the visible post card to a JPEG file in the visitor's browser. Cross-origin remote images may be excluded by browser security; files served by this same portal are supported.
- PDF attachment names open/download directly from GridFS.

## Notes before public launch

- The Facebook share URL is a share link, not an API that posts to the Panchayat Facebook page. Posting to an official Page requires Meta app permissions and authorised Page access.
- Facebook share uses the server-rendered per-post Open Graph landing route; configure `PUBLIC_BASE_URL` to your final HTTPS domain for correct previews.
- Consider regular MongoDB backups and a second admin account/role system before production use.
- Use a strong unique admin password and never commit `.env` to source control.
- For high-volume public deployment, add malware scanning and upload quotas.


## Free hosting profile

This package can be tested on a Render Free Node.js web service with MongoDB Atlas Free.
The free Atlas cluster has a hard storage limit (currently 512 MB); images and PDFs in GridFS
consume that same database storage. The free profile therefore limits each upload to 5 MB and
each post to 3 files. Compress images and keep PDFs small. Render Free services sleep after
15 minutes without traffic and have an ephemeral local filesystem; uploaded content persists
because this application stores it in MongoDB, not on the Render filesystem. Free hosting is
for testing/low-volume use and has no production uptime guarantee. Check provider limits before
launch and maintain independent database exports.

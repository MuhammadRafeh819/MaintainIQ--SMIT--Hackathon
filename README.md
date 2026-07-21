# MaintainIQ

MaintainIQ is a modern maintenance operations platform designed to help organizations manage physical assets, track maintenance issues, and enable fast public reporting through QR-enabled asset links. The product combines a secure internal dashboard with a lightweight public-facing experience so facilities teams can move from issue detection to resolution more efficiently.

Live demo: https://smit-hackathon-fee0db.netlify.app/#

## Overview

MaintainIQ brings together three core workflows:

- Asset management for registering, categorizing, and monitoring equipment
- Issue tracking for logging, prioritizing, and resolving maintenance problems
- Public QR-based reporting so anyone can report an issue directly from an asset label or shared link

The application is built as a client-side web app with Supabase for authentication, database storage, and role-based access control.

## Key Features

- Secure sign-in and registration for administrators and technicians
- Central dashboard with asset and issue health metrics
- Asset registry with filtering, search, status tracking, and service scheduling
- Issue management workflow with priority, category, and status tracking
- Public asset page for anonymous issue reporting via QR or direct link
- Structured event history for audit-friendly maintenance tracking

## Tech Stack

- Frontend: HTML, CSS, JavaScript
- Backend / Data: Supabase
- Authentication: Supabase Auth
- Database features: PostgreSQL tables, Row-Level Security, triggers, and views
- Deployment: Static hosting (Netlify-compatible)

## Project Structure

```text
maintainiq/
├── index.html
├── public-asset.html
├── css/
├── js/
│   ├── auth.js
│   ├── assets.js
│   ├── dashboard.js
│   ├── issues.js
│   ├── public-page.js
│   ├── router.js
│   ├── config.js
│   ├── utils.js
│   └── secret.js-exp
├── schema.sql
└── README.md
```

## How It Works

### Internal Operations Portal
Authenticated users can:

- view a maintenance dashboard
- manage assets and service schedules
- create and track issues
- assign work and monitor issue progress

### Public Reporting Flow
A public asset page can be shared or linked to a QR code. Visitors can:

- view safe asset information
- report a maintenance issue without needing to log in

## Local Setup

### 1. Clone the repository

```bash
git clone <repository-url>
cd maintainiq
```

### 2. Add your Supabase credentials
Create a file named `js/secret.js` using the provided template:

```bash
cp js/secret.js-exp js/secret.js
```

Then update the file with your actual Supabase values:

```js
const SUPABASE_URL = 'your-supabase-url';
const SUPABASE_ANON_KEY = 'your-supabase-anon-key';
```

### 3. Run the app locally
This project is a static web app, so it must be served from a local web server rather than opened directly as a file.

Using Python:

```bash
python -m http.server 8080
```

Then open:

```text
http://localhost:8080/
```

### 4. Set up the database schema
In your Supabase project:

1. Open the SQL Editor
2. Create a new query
3. Paste the contents of `schema.sql`
4. Run the script

This creates the tables, policies, views, triggers, and helper functions required by the app.

## Deployment

MaintainIQ can be deployed as a static site on platforms such as Netlify, Vercel, or any basic static hosting provider.

Deployment notes:

- Upload the project root as the published site
- Ensure `js/secret.js` is present with production Supabase credentials
- No build step is required for this project

## Usage Notes

- Administrators can create and edit assets
- Technicians can work with assigned maintenance records and issue updates
- The public page is intentionally limited to safe asset data to preserve privacy and reduce exposure of internal details

## Future Enhancements

Potential improvements for the next version include:

- role-based workflow automation for technicians and managers
- notification emails or Slack updates for critical issues
- QR code generation and printing directly from the asset UI
- analytics and reporting dashboards for maintenance trends

## Conclusion

MaintainIQ demonstrates a practical, real-world solution for maintenance operations management. It combines usability, role-based access, and public issue reporting into a single polished web application suitable for portfolio presentation and internship-level project discussion.

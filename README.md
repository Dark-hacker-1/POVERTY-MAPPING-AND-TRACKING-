🌍 Poverty Mapping & Tracking

A Community-Powered Platform to Report, Map and Resolve Local Problems

Poverty Mapping & Tracking is a web-based community platform designed to help citizens report local problems, enable volunteers to resolve them, and promote transparency through public issue tracking.

🚀 Live Project

- Live Website: https://agent-6b2614617d6a4ac7--poverty-mapping-tracking.netlify.app/
- Supabase Project URL: https://ldrvlwcjbwttuzsnwbab.supabase.co
- Source Code: Available in this GitHub repository.

🎯 Project Objective

The main objective is to create a community-driven digital platform where citizens can report local problems with evidence and location details, while volunteers can take responsibility for resolving those problems.

The platform aims to encourage community participation, improve accountability and support transparent problem resolution.

✨ Key Features

👤 Citizen Features

- Citizen registration and login.
- Report local community problems.
- Upload photographs and supporting evidence.
- Provide location information.
- Track the status of submitted reports.
- View public reports and resolution updates.

🤝 Volunteer Features

- Volunteer registration and login.
- Discover nearby community problems.
- Claim responsibility for eligible reports.
- Update problem resolution status.
- Upload proof of completed work.

🌐 Public Transparency

- Publicly accessible homepage.
- View community-reported problems.
- Track issue progress and resolution.
- Promote transparency and accountability.

🗺️ Location-Based Mapping

- Interactive map integration.
- Location-based issue reporting.
- Nearby problem discovery for volunteers.

🛠️ Technologies Used

Technology| Purpose
React| Frontend development
TypeScript| Type-safe development
Vite| Development and build tool
Supabase| Backend and database
Supabase Authentication| User registration and login
Supabase Storage| Evidence and image storage
Leaflet| Interactive maps
React Router| Application navigation
Lucide React| Icons
Netlify| Website deployment
GitHub| Source code management

🏗️ System Architecture

1. Frontend: React and TypeScript provide the user interface.
2. Authentication: Supabase manages user registration and login.
3. Database: Supabase stores user profiles and community issue information.
4. Storage: Supabase Storage manages uploaded evidence.
5. Mapping: Leaflet provides interactive location-based maps.
6. Deployment: Netlify hosts the publicly accessible application.

⚙️ Installation and Setup

Prerequisites

- Node.js
- npm
- Git
- Supabase account


Install Dependencies

npm install

Configure Environment Variables

Create a ".env" file in the project root:

VITE_SUPABASE_URL=https://ldrvlwcjbwttuzsnwbab.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY

Use only the frontend-safe Supabase publishable or legacy anon key. Never expose secret or service-role keys.

Run Locally

npm run dev

Build for Production

npm run build

The production build will be generated in the "dist" directory.

🔐 Security

- Supabase Authentication for account management.
- Row Level Security (RLS) for database access control.
- Protected backend operations.
- Environment variables for configuration.
- Public access is limited to information intended for public viewing.

🌱 Social Impact

This project supports SDG 10 – Reduced Inequalities by encouraging inclusive community participation and providing a digital platform for identifying and addressing local problems.

It promotes:

- Equal opportunities for community participation.
- Volunteer engagement.
- Public accountability.
- Accessible problem reporting.
- Transparent community development.

🔮 Future Enhancements

- Advanced location-based notifications.
- Improved analytics and reporting dashboards.
- Community participation statistics.
- Enhanced volunteer activity tracking.
- Multilingual support.
- Improved mobile experience.

👨‍💻 Project Information

Project Name: Poverty Mapping & Tracking

Project Category: Social Impact / Community Development

Development Stack: React, TypeScript, Supabase and Netlify

Deployment Platform: Netlify

Database and Backend: Supabase

---

Project Vision

"Empowering communities through technology, transparency and collective action."

Built for a better future. 🌍

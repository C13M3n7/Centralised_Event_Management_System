# COS40005 Centralised Event Management System

A comprehensive event management platform built with SvelteKit, Firebase, and Tailwind CSS. This system facilitates seamless event organization, vendor management, ticketing, and food & beverage ordering for local community events.

## 🌟 Features

### 👥 Multi-Role Authentication System
- **User Dashboard**: Event browsing, ticket purchasing, F&B ordering, loyalty program
- **Vendor Dashboard**: Application management, order processing, analytics, inventory
- **Admin Dashboard**: User management, event oversight, vendor verification, system analytics

### 🎫 Event Management
- Event creation and management
- Dynamic ticket pricing and availability
- QR code generation for tickets
- Real-time event updates and notifications

### 🍕 Food & Beverage System
- Vendor-specific F&B menus
- Cart functionality with real-time pricing
- Order management and tracking
- Integrated payment processing

### 💳 Payment Integration
- Secure payment processing
- Multiple payment methods support
- Transaction history and receipts
- Automated invoicing

### 📱 Modern Features
- Progressive Web App (PWA) capabilities
- **Push notifications** with Firebase Cloud Messaging
- Real-time notifications and announcements
- QR code scanning
- Responsive design for all devices
- Image compression and optimization

## 🛠️ Tech Stack

### Frontend
- **SvelteKit** - Modern web framework
- **TypeScript** - Type-safe development
- **Tailwind CSS v4** - Utility-first styling
- **Vite** - Fast build tool and dev server

### Backend & Services
- **Firebase Auth** - User authentication
- **Firestore** - NoSQL database
- **Firebase Functions** - Serverless functions
- **Firebase Storage** - File storage
- **Firebase Cloud Messaging** - Push notifications
- **MailerSend** - Email services

### Development Tools
- **Vitest** - Unit testing framework
- **Storybook** - Component development
- **ESLint + Prettier** - Code formatting
- **TypeScript** - Type checking

## 🚀 Getting Started

### Prerequisites
- Node.js 22+
- Firebase CLI
- npm/yarn/pnpm

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/teoje757/COS40005_Centralised_Event_Management_System.git
   cd COS40005_Centralised_Event_Management_System
   ```

2. **Install dependencies**
   ```bash
   npm install
   cd functions
   npm install
   cd ..
   ```

3. **Set up Firebase**
   ```bash
   # Login to Firebase
   firebase login
   
   # Set the project
   firebase use event-management-e606a
   ```

4. **Configure environment variables**
   - Copy `.env.example` to `.env`
   - Update Firebase web app config in `src/lib/firebase.ts`
   - **SECURITY**: Set up Firebase Admin SDK credentials using environment variables (see Environment Variables section below)

5. **Start development server**
   ```bash
   npm run dev
   ```

6. **Start Firebase emulators** (optional, for local development)
   ```bash
   firebase emulators:start
   ```

## 📁 Project Structure

```
src/
├── features/              # Feature-based modules
│   ├── adminDashboard/    # Admin management features
│   ├── authentication/   # Auth services and components
│   ├── events/           # Event management
│   ├── fnb/              # Food & beverage system
│   ├── profile/          # User profile management
│   ├── shared/           # Shared components and utilities
│   ├── support/          # Help and support features
│   ├── vendor-auth/      # Vendor authentication
│   └── vendorDashboard/  # Vendor management features
├── lib/                  # Shared libraries and utilities
├── routes/               # SvelteKit routes
└── stories/              # Storybook stories

functions/                # Firebase Cloud Functions
├── lib/                  # Function modules
│   ├── admin/           # Admin operations
│   ├── auth/            # Authentication functions
│   ├── notification/    # Notification services
│   ├── user/            # User management
│   └── vendor/          # Vendor operations
└── utils/               # Utility functions
```

## 🔧 Development Scripts

```bash
# Development
npm run dev              # Start dev server
npm run build           # Build for production
npm run preview         # Preview production build

# Code Quality
npm run lint            # Lint code
npm run format          # Format code
npm run check           # Type checking

# Testing
npm run test            # Run unit tests
npm run test:unit       # Run unit tests (watch mode)

# Storybook
npm run storybook       # Start Storybook dev server
npm run build-storybook # Build Storybook

# Firebase
cd functions && npm run deploy  # Deploy cloud functions
firebase deploy                 # Deploy entire project
```

## 🔐 Environment Variables

For security, Firebase Admin SDK credentials must be configured using environment variables. **Never commit service account keys to your repository**.

### Required Environment Variables

Create a `.env` file in the root directory with the following variables:

```bash
# Firebase Web App Configuration (for client-side)
VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
VITE_FIREBASE_APP_ID=your-app-id

# Firebase Admin SDK Configuration (for server-side)
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_PRIVATE_KEY_ID=your-private-key-id
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nyour-private-key\n-----END PRIVATE KEY-----"
FIREBASE_CLIENT_EMAIL=your-service-account@your-project.iam.gserviceaccount.com
FIREBASE_CLIENT_ID=your-client-id
FIREBASE_CLIENT_X509_CERT_URL=https://www.googleapis.com/robot/v1/metadata/x509/your-service-account%40your-project.iam.gserviceaccount.com
```

### Setting up Firebase Admin Credentials

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select your project
3. Go to Project Settings → Service Accounts
4. Generate a new private key
5. **Download the JSON file and extract the values for your .env file**
6. **DO NOT commit the JSON file to git - use only environment variables**

## 🌐 Deployment

### Production Website
The application is live at **[www.cityservicesevent.com](https://www.cityservicesevent.com)** hosted on SquareSpace.

### Netlify (Frontend)
The frontend is configured for deployment on Netlify with the SvelteKit Netlify adapter.

```bash
npm run build
# Deploy to Netlify
```

### Firebase (Backend)
Cloud functions and database are hosted on Firebase.

```bash
firebase deploy
```

## 📋 Key Features Breakdown

### User Features
- **Event Discovery**: Browse and search events
- **Ticket Management**: Purchase and manage tickets
- **F&B Ordering**: Order food and beverages for events
- **Profile Management**: Update personal information and preferences
- **Loyalty Program**: Earn and redeem loyalty points

### Vendor Features
- **Application System**: Apply to become a vendor
- **Order Management**: Process and track F&B orders
- **Analytics Dashboard**: View sales and performance metrics
- **Inventory Management**: Manage menu items and availability

### Admin Features
- **User Management**: Oversee user accounts and roles
- **Vendor Verification**: Approve and manage vendor applications
- **Event Oversight**: Monitor and manage events
- **System Analytics**: View platform-wide statistics
- **Notification System**: Send announcements and updates

## 🔐 Security Features

- Role-based access control (RBAC)
- Firebase Security Rules
- Input validation and sanitization
- Secure payment processing
- Image upload restrictions
- Rate limiting on sensitive operations

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is part of the COS40005 Computing Technology Project A and COS40006 Computing Technology Project B courses at Swinburne University of Technology.

## 👨‍💻 Authors

- **teoje757** - *Team Lead & Developer*
- **Jaynew24** - *Developer*
- **Posiden216** - *Developer*
- **YueXin424** - *Developer*
- **C13M3n7** - *Developer*

---

Built with ❤️ using SvelteKit and Firebase

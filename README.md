# Dental App

A React Native dental application built with Expo for both iOS and Android platforms.

## Features

- **Dashboard**: Overview of dental practice activities
- **Notes**: AI-powered dental note taking with SOAP format
- **History**: Patient visit history
- **Analytics**: Practice analytics and insights
- **Prescription (Rx Help)**: Prescription assistance
- **More**: Additional settings and options

## Tech Stack

- **React Native** with Expo
- **TypeScript** for type safety
- **React Navigation** for navigation
- **Expo** for cross-platform development

## Project Structure

```
DentalApp/
├── src/
│   ├── components/     # Reusable UI components
│   ├── screens/        # Screen components
│   ├── navigation/     # Navigation configuration
│   ├── theme/          # Theme and styling
│   ├── types/          # TypeScript type definitions
│   ├── constants/      # Constants and mock data
│   ├── utils/          # Utility functions
│   ├── hooks/          # Custom React hooks
│   └── services/       # API and service layers
├── assets/             # Images and static assets
├── __tests__/          # Test files
└── App.tsx             # Main entry point
```

## Getting Started

### Prerequisites

- Node.js (v18 or higher)
- npm or yarn
- Expo CLI (`npm install -g expo-cli`)
- For iOS: Xcode (macOS only)
- For Android: Android Studio with SDK

### Installation

1. Install dependencies:

```bash
npm install
```

2. Start the development server:

```bash
npm start
```

3. Run on iOS:

```bash
npm run ios
```

4. Run on Android:

```bash
npm run android
```

## Development

The app uses a production-standard folder structure to ensure scalability and maintainability:

- **Components**: Reusable UI components (Button, Card, TextInput, etc.)
- **Screens**: Individual screen components for each route
- **Navigation**: Tab and stack navigation setup
- **Theme**: Centralized color palette, spacing, and styling constants
- **Types**: TypeScript interfaces for type safety
- **Constants**: Mock data and configuration values

## UI Design

The app features a modern, clean interface with:

- Teal-themed color scheme
- Card-based layouts
- Smooth navigation
- Responsive design for mobile devices

## Future Enhancements

- Authentication system
- Real-time sync with backend
- Voice recording integration
- AI-powered note generation
- Patient management system
- Appointment scheduling

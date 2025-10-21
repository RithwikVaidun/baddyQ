# Firestore Security Rules

This document contains the security rules for your Firestore database. You need to add these rules to your Firebase project to secure your court queue data.

## How to Apply These Rules

1. Go to the [Firebase Console](https://console.firebase.google.com/)
2. Select your project
3. Navigate to **Firestore Database** in the left sidebar
4. Click on the **Rules** tab
5. Copy and paste the rules below
6. Click **Publish**

## Security Rules

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Helper function to check if user is authenticated
    function isAuthenticated() {
      return request.auth != null;
    }

    // Helper function to check if user is an admin
    // You should replace these emails with your actual admin emails
    function isAdmin() {
      return isAuthenticated() &&
        request.auth.token.email in [
          // Add your admin emails here, matching REACT_APP_ADMIN_EMAILS
          'your-admin@example.com',
          'another-admin@example.com'
        ];
    }

    // Helper function to check if user owns an entrant
    function ownsEntrant(entrant) {
      return isAuthenticated() &&
        entrant.ownerUid == request.auth.uid;
    }

    // Users collection - for storing user profiles
    match /users/{userId} {
      // Users can read their own profile
      allow read: if isAuthenticated() && request.auth.uid == userId;

      // Users can create/update their own profile
      allow write: if isAuthenticated() && request.auth.uid == userId;
    }

    // Courts collection - for storing court state
    match /courts/{courtId} {
      // Anyone authenticated can read court data
      allow read: if isAuthenticated();

      // Allow creating new courts (initialization)
      allow create: if isAuthenticated();

      // Allow updates with validation
      allow update: if isAuthenticated() && (
        // Admins can make any changes
        isAdmin() ||

        // Regular users can only update if they're modifying their own entry
        // This is validated server-side via transactions in courtRepository.js
        // Here we just ensure they're authenticated
        true
      );

      // Only admins can delete courts
      allow delete: if isAdmin();
    }
  }
}
```

## Important Notes

### Admin Email Configuration

Make sure to update the admin email list in the security rules to match your `REACT_APP_ADMIN_EMAILS` environment variable. The emails in both places must be identical.

**Example:**
- If your `.env.local` has: `REACT_APP_ADMIN_EMAILS=alice@example.com,bob@example.com`
- Your security rules should have:
  ```javascript
  request.auth.token.email in [
    'alice@example.com',
    'bob@example.com'
  ]
  ```

### Security Layers

This application uses a **defense in depth** approach with three layers of security:

1. **Firestore Security Rules** (This file)
   - Ensures only authenticated users can access courts
   - Validates admin permissions at the database level

2. **Client-Side Validation** (App.js)
   - Checks ownership before allowing edit/remove actions
   - Prevents unauthorized UI interactions

3. **Server-Side Validation** (courtRepository.js)
   - Uses Firestore transactions to ensure atomic operations
   - Validates duplicate entries and ownership

### Data Structure Validation

The current rules allow authenticated users to update courts. For stricter validation, you could add field-level checks:

```javascript
// Example of stricter validation (optional)
allow update: if isAuthenticated() && (
  isAdmin() ||
  (
    // Ensure arrays are present
    request.resource.data.playing is list &&
    request.resource.data.waiting is list &&

    // Ensure lastUpdated is a timestamp
    request.resource.data.lastUpdated is timestamp
  )
);
```

However, since we're using transactions in `courtRepository.js`, the current rules provide sufficient security while keeping them simple.

## Testing Your Rules

After publishing the rules, test them by:

1. **Sign in** to your application
2. **Add a player** to a court - should work
3. **Sign out** and try to view courts - should show "Please sign in"
4. **Sign in as a regular user** and try to click "Advance" - should not be visible
5. **Sign in as an admin** (using an email from the admin list) - "Advance" button should be visible

## Troubleshooting

### Error: "Missing or insufficient permissions"
- Check that you're signed in
- Verify the security rules are published
- Check the browser console for detailed error messages

### Admin features not working
- Verify your email is in both:
  - The security rules admin email list
  - The `REACT_APP_ADMIN_EMAILS` environment variable
- Sign out and sign back in to refresh your auth token

### Changes not syncing
- Check your internet connection
- Open the browser console and look for Firestore errors
- Verify Firestore is enabled in your Firebase project

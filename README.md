# WashWise — School Laundry System

A secure, responsive laundry reservation and monitoring platform for school students and administrators.

## Live Demo

[Open WashWise](https://xavierriwa-png.github.io/xavier-martschool-laundry-system/)

## Features

- Email/password signup and login with Supabase Auth
- Private, account-specific bookings
- Real-time washer and dryer availability
- Secure reservation and cancellation functions
- Prevents overlapping reservations for the same machine
- Responsive dashboard for desktop and mobile
- Admin-only machine-status controls
- Row-level security for every database table

## Security

- Supabase Auth manages password hashing, sessions, and email verification.
- Row-Level Security (RLS) restricts users to their own profiles and bookings.
- Admin access is role-controlled and cannot be changed by students.
- Reservation and cancellation operations run through restricted database functions.
- Database constraints prevent overlapping machine reservations.
- Only the public Supabase publishable key is included in the browser app.
- The service-role key is never stored in this repository or browser code.

## Backend

The backend uses Supabase PostgreSQL and Auth. Apply the migration in `20261211000000_washwise_schema.sql` to a Supabase project before deploying the app.

The migration creates:

- `profiles`
- `machines`
- `bookings`
- RLS policies
- Admin-role protections
- Secure reservation and cancellation functions
- Initial machine records

## Configuration

Update `supabase-config.js` with your Supabase project URL and public publishable/anon key:

```js
window.WASHWISE_CONFIG = {
  supabaseUrl: "https://your-project.supabase.co",
  supabasePublishableKey: "your-public-key"
};
```

Configure the Supabase Auth site URL and redirect URL to match the deployed GitHub Pages URL.

## Admin Setup

After a user signs up, promote the intended administrator directly in Supabase SQL:

```sql
update public.profiles
set role = 'admin'
where id = '<authenticated-user-uuid>';
```

## Project Structure

```text
index.html                            # Application layout and authentication UI
styles.css                            # Responsive visual system
secure-app.js                         # Supabase Auth and database integration
supabase-config.js                    # Public Supabase browser configuration
20261211000000_washwise_schema.sql    # Database schema and security policies
```

## Local Preview

Open `index.html` through a local web server. The app requires a configured Supabase project and internet access for the Supabase client.

## License

This project is available under the MIT License.

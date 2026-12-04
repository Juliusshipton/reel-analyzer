This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Supabase authentication setup

Set these environment variables before starting the application:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

In the Supabase dashboard:

1. Enable email/password authentication under **Authentication → Sign In / Providers**.
2. To enable Google sign-in, enable the Google provider and add its OAuth client ID and secret. In the Google OAuth client, set the authorized redirect URI to `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Add your app URLs under **Authentication → URL Configuration**. Set the Site URL (for local development, `http://localhost:3000`) and add each app callback URL to the redirect URL allow list, including `http://localhost:3000/auth/callback` and `http://localhost:3000/auth/confirm` and your production callback URL.

With email confirmation enabled, account creation sends a confirmation link and signs the user in after confirmation. New users complete the onboarding survey before reaching the dashboard; returning users who have already submitted it continue to the dashboard.

### Onboarding survey database setup

The full database schema in `src/lib/supabase/schema.sql` includes the onboarding survey table and its row-level security policy. For an existing Supabase project, run `src/lib/supabase/migrations/20261113_add_user_surveys.sql` in the Supabase SQL Editor to add survey storage.

### User roles and automated search access

The full database schema assigns every new account the `User` role by default. Users can access the dashboard except for Automated Search Settings; only accounts with the `Admin` role can view or change those settings. For an existing Supabase project, run `src/lib/supabase/migrations/20261201_add_user_roles.sql` in the Supabase SQL Editor. This creates default `User` roles for existing accounts and restricts automated-search settings at the database level.

Promote an account to Admin in the Supabase SQL Editor by replacing the email below:

```sql
UPDATE public.user_roles AS roles
SET role = 'Admin'
FROM auth.users AS auth_user
WHERE roles.user_id = auth_user.id
  AND auth_user.email = 'admin@example.com';
```

Role changes are intentionally not available to signed-in users through the application.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

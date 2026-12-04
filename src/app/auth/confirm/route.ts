/**
 * To use email OTP with token hash, change the following in Supabase (Note: this function is not available in the free tier without setting up a custom SMTP):
 *  In Authentication > Emails > Reset Password, set the link href to "{{ .SiteURL }}/auth/confrim?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password"
 *  In Authentication > URL Configuration > Redirect URLs, add {{ .SiteURL }}/auth/confirm or http://localhost:3000/auth/confirm (local)
 */

import { type EmailOtpType } from '@supabase/supabase-js'
import { type NextRequest } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
    const { searchParams } = new URL(request.url)
    const next = searchParams.get('next') ?? '/reset-password'

    /* 
    // To use with working token hash supabase setup
    const token_hash = searchParams.get('token_hash')
    const type = searchParams.get('type') as EmailOtpType | null

    if (token_hash && type) {
        const supabase = await createClient()
        const { error } = await supabase.auth.verifyOtp({
        type,
        token_hash,
        })

        if (!error) {
        redirect(next)
        }
    }

    redirect('/login?error=invalid_or_expired_link') 
    */

    // To use if token hash cannot be setup, user must be signed in for reset password page to populate
    redirect(next) 
}
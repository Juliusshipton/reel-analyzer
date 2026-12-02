"use server";

import { createClient } from "@/lib/supabase/server";

/**
 * To enable current password verification for updatePassword, do the following in Supabase:
 * Dashboard -> Authentication -> Sign In / Providers -> Email -> toggle on "Require current password when changing password"
 */

async function getAuthClient() {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if ( !user ) {
        throw new Error("User not recognized");
    }
    return { supabase, user };
};

async function updateUsername( username: string ) {
    const { supabase, user } = await getAuthClient();
    
    const { error } = await supabase
        .from("users")
        .update({ name: username })
        .eq('id', user.id)
        .single();
    
    if (error) {
        throw new Error(`Unable to update username: ${error.message}`);
    } 
    
};

async function updateEmail( userEmail: string ) {
    const { supabase } = await getAuthClient();

    const { error } = await supabase.auth.updateUser({
        email: userEmail,
    });

    if (error) {
        throw new Error(`Unable to update user email: ${error.message}`);
    } 
}

export async function updateUserInfo(formData: FormData) {
    const username = String(formData.get("username") || "").trim();
    const email = String(formData.get("email") || "").trim();

    if (!username || !email) {
        throw new Error("Username and email fields required");
    }

    await updateUsername(username);
    await updateEmail(email);   
}

export async function updatePassword(formData: FormData) {
    const verifyPassword = String(formData.get("oldPassword") ?? "").trim();
    const password = String(formData.get("password") ?? "").trim();
    const confirmPassword = String(formData.get("confirmPassword") ?? "").trim();

    if (!verifyPassword || !password || !confirmPassword) {
        throw new Error("All fields required.");
    }
    if (password !== confirmPassword) {
        throw new Error("New passwords do not match.");
    }
    
    const { supabase } = await getAuthClient();

    const { error } = await supabase.auth.updateUser({
        current_password: verifyPassword,
        password: password
    });

    if (error) {
        throw new Error(error.message);
    }
}
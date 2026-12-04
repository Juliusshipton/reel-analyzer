"use server";

import { createClient } from "@/lib/supabase/server";
import { headers } from "next/headers";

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
};

export async function updateUserInfo(formData: FormData) {
    const username = String(formData.get("username") || "").trim();
    const email = String(formData.get("email") || "").trim();

    if (!username || !email) {
        throw new Error("All fields required");
    }

    const { supabase } = await getAuthClient();

    const { data: { user }, } = await supabase.auth.getUser();

    if (!user) { throw new Error("User not recognized.") }

    const { data } = await supabase.from('users').select('name').eq('id', user.id).single();
    const name = data?.name;
    
    if (user.email === email && name === username) {
        throw new Error("No fields were changed, please update at least one field.");
    } 

    if (name !== username) {
        await updateUsername(username);
    }
     
    if (user.email !== email) {
        await updateEmail(email);
        return true;  
    }

    return false;  
};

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
};

export async function resetPassword(formData: FormData) {
    const password = String(formData.get("password") ?? "").trim();
    const confirmPassword = String(formData.get("confirmPassword") ?? "").trim();

    if (!password || !confirmPassword) {
        throw new Error("All fields required.");
    }
    if (password !== confirmPassword) {
        throw new Error("New passwords do not match.");
    }

    const { supabase } = await getAuthClient();

    // TODO: Fix auth bug
    const { error } = await supabase.auth.updateUser({
        password: password
    });

    if (error) {
        throw new Error(error.message);
    }
};

export async function requestReset(email: string) {
    if (!email) {
        throw new Error("Email required.");
    }

    const origin = (await headers()).get("origin");
      if (!origin) {
        return {
          error: "Unable to determine the confirmation URL. Please try again.",
        };
      }
    
    const { supabase } = await getAuthClient();

    const { error } = await supabase.auth.resetPasswordForEmail(
        email,
        {
            redirectTo: new URL("/reset-password", origin).toString(),
        }
    );

    if (error) {
        throw new Error(error.message);
    }
};
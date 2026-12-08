import "dotenv/config";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import userModel from "../models/users.model.js";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
const googleCallbackUrl = process.env.GOOGLE_CALLBACK_URL;

if (googleClientId && googleClientSecret && googleCallbackUrl) {
    try {
        new URL(googleCallbackUrl);
    } catch {
        throw new Error("GOOGLE_CALLBACK_URL must be an absolute URL.");
    }
}

async function uniqueUsername(displayName) {
    const base = displayName?.trim().replace(/\s+/g, "_") || "google_user";
    let username = base;
    let suffix = 1;

    while (await userModel.exists({ username })) {
        username = `${base}_${suffix++}`;
    }

    return username;
}

if (googleClientId && googleClientSecret && googleCallbackUrl) {
    passport.use(new GoogleStrategy({
        clientID: googleClientId,
        clientSecret: googleClientSecret,
        callbackURL: googleCallbackUrl
    }, async (_accessToken, _refreshToken, profile, done) => {
        try {
            let user = await userModel.findOne({ googleId: profile.id });
            const avatar = profile.photos?.[0]?.value;
            if (user) {
                if (!user.avatar && avatar) {
                    user.avatar = avatar;
                    await user.save();
                }
                return done(null, user);
            }

            const email = profile.emails?.[0]?.value;
            if (!email) return done(new Error("Google account did not provide an email"));

            user = await userModel.findOne({ email });
            if (user) {
                user.googleId = profile.id;
                if (!user.avatar && avatar) user.avatar = avatar;
                await user.save();
                return done(null, user);
            }

            user = await userModel.create({
                googleId: profile.id,
                username: await uniqueUsername(profile.displayName),
                email,
                avatar: avatar || "",
                role: "customer"
            });
            return done(null, user);
        } catch (error) {
            return done(error);
        }
    }));
}

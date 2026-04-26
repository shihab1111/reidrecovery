/* eslint-disable @typescript-eslint/no-explicit-any */
import passport, { Profile } from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import {
  Strategy as GoogleStrategy,
  VerifyCallback,
} from "passport-google-oauth20";
import { Strategy as AppleStrategy } from "passport-apple";
import bcrypt from "bcryptjs";




import { envVars } from "./env";
import { User } from "../modules/user/user.model";
import { AuthProviderType, Role } from "../modules/user/user.interface";

// ✅ Local strategy (BLOCK oauth accounts)
passport.use(
  new LocalStrategy(
    { usernameField: "email", passwordField: "password" },
    async (email, password, done) => {
      try {
        const user = await User.findOne({ email }).select("+password");
        if (!user) return done(null, false, { message: "Invalid email or password" });

        if (user.isDeleted) return done(null, false, { message: "User deleted" });

        if (user.isblocked) return done(null, false, { message: "User is blocked" });

        const isMatch = await bcrypt.compare(password, user.password || "");
        if (!isMatch) return done(null, false, { message: "Invalid email or password" });

        return done(null, user);
      } catch (err) {
        return done(err);
      }
    }
  )
);

// ✅ Google strategy
passport.use(
  new GoogleStrategy(
    {
      clientID: envVars.GOOGLE_AUTH.GOOGLE_CLIENT_ID,
      clientSecret: envVars.GOOGLE_AUTH.GOOGLE_CLIENT_SECRET,
      callbackURL: envVars.GOOGLE_AUTH.GOOGLE_CALLBACK_URL,
    },
    async (
      _accessToken: string,
      _refreshToken: string,
      profile: Profile,
      done: VerifyCallback
    ) => {
      try {
        const email = profile.emails?.[0]?.value?.toLowerCase();
        const googleId = profile.id;

        if (!email) return done(null, false, { message: "No email found from Google" });

        // 1. Try finding by Google provider ID first
        let user = await User.findOne({
          "auth_providers.provider": AuthProviderType.GOOGLE,
          "auth_providers.providerID": googleId,
        });

        // 2. If not found, try finding by email (same user with different provider)
        if (!user) {
          user = await User.findOne({ email });
        }

        if (user && user.isDeleted) return done(null, false, { message: "User is deleted" });

        if (!user) {
          // 3. Create new user with Google provider
          user = await User.create({
            email,
            name: profile.displayName,
            picture: profile.photos?.[0]?.value,
            role: Role.DRIVER,
            isVerified: true,
            auth_providers: [
              { provider: AuthProviderType.GOOGLE, providerID: googleId },
            ],
          });
        } else {
          // 4. Add Google provider if missing (email-based linking)
          const hasGoogle = user.auth_providers?.some(
            (p: any) => p.provider === AuthProviderType.GOOGLE && p.providerID === googleId
          );
          if (!hasGoogle) {
            await User.updateOne(
              { _id: user._id },
              {
                $addToSet: {
                  auth_providers: {
                    provider: AuthProviderType.GOOGLE,
                    providerID: googleId,
                  },
                },
              }
            );
          }
        }

        return done(null, user);
      } catch (error) {
        return done(error);
      }
    }
  )
);

passport.use(
  new AppleStrategy(
    {
      clientID: envVars.APPLE_AUTH.APPLE_CLIENT_ID, // Service ID
      teamID: envVars.APPLE_AUTH.APPLE_TEAM_ID,
      keyID: envVars.APPLE_AUTH.APPLE_KEY_ID,
      privateKeyString: envVars.APPLE_AUTH.APPLE_PRIVATE_KEY_PATH,
      callbackURL: envVars.APPLE_AUTH.APPLE_CALLBACK_URL,
      scope: ["name", "email"],
      passReqToCallback: false, // 👈 REQUIRED for TS
    },
    async (
      _accessToken: string,
      _refreshToken: string,
      idToken: any,
      profile: any,
      done: any,
    ) => {
      try {
        let decodedIdToken: any = idToken;
        if (typeof idToken === 'string') {
          try {
            const payload = idToken.split('.')[1];
            decodedIdToken = JSON.parse(Buffer.from(payload, 'base64').toString());
          } catch (err) {
            // handle decode error
          }
        }

        // Apple unique id => decodedIdToken.sub or profile.id
        const appleId = (decodedIdToken && typeof decodedIdToken === 'object' ? decodedIdToken.sub : undefined) || profile?.id;

        const email = profile?.email || decodedIdToken?.email; // extract from token if not in profile
        const fullName = profile?.name
          ? `${profile.name.firstName ?? ""} ${profile.name.lastName ?? ""}`.trim()
          : undefined;

        if (!appleId || typeof appleId !== 'string') {
          return done(null, false, { message: "No Apple user id found" });
        }

        // ✅ Find by provider first
        let user = await User.findOne({
          "auth_providers.provider": AuthProviderType.APPLE,
          "auth_providers.providerID": appleId,
        });

        // fallback by email (only if present)
        if (!user && email) {
          user = await User.findOne({ email });
        }

        if (user) {
          if (user.isDeleted) {
            return done(null, false, { message: "User is deleted" });
          }
          // If user exists but is not verified, we verify them now because Apple has verified the email
          if (!user.isVerified) {
            await User.updateOne({ _id: user._id }, { isVerified: true });
            user.isVerified = true;
          }
        }

        if (!user) {
          try {
            user = await User.create({
              email: email || `${appleId}@apple.com`,
              name: fullName || "Apple User",
              role: Role.DRIVER,
              isVerified: true,
              auth_providers: [
                { provider: AuthProviderType.APPLE, providerID: appleId },
              ],
            });
          } catch (createErr: any) {
            return done(createErr);
          }
        } else {
          const hasApple = user.auth_providers?.some(
            (p: any) => p.provider === AuthProviderType.APPLE,
          );

          if (!hasApple) {
            await User.updateOne(
              { _id: user._id },
              {
                $addToSet: {
                  auth_providers: {
                    provider: AuthProviderType.APPLE,
                    providerID: appleId,
                  },
                },
              },
            );
          }

          // store email/name if missing (first-time only issue)
          const update: any = {};
          if (!user.email && email) update.email = email;
          if (
            (!user.name || user.name === "Apple User") &&
            fullName
          ) {
            update.name = fullName;
          }
          if (Object.keys(update).length) {
            await User.updateOne({ _id: user._id }, update);
          }
        }

        return done(null, user);
      } catch (error: any) {
        return done(error);
      }
    },
  ),
);
export default passport;

import userModel, { ALLOWED_SIGNUP_ROLES } from "../models/users.model.js";
import jwt from "jsonwebtoken"
import bcrypt from "bcryptjs"
import { toPublicUser } from "../utils/public-user.js"

const cookieOptions = {
    httpOnly: true,
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    secure: process.env.NODE_ENV === "production"
}

async function registerUser(req, res) {
   try {
    const { username: rawUsername, email: rawEmail, password, role: requestedRole, inviteCode } = req.body || {};
    if (
        typeof rawUsername !== "string" || !rawUsername.trim() ||
        typeof rawEmail !== "string" || !rawEmail.trim() ||
        typeof password !== "string" || !password
    ) {
        return res.status(400).json({ message: "Username, email and password are required" });
    }

    const username = rawUsername.trim();
    const email = rawEmail.trim();
    let role = ALLOWED_SIGNUP_ROLES.has(requestedRole) ? requestedRole : "customer";
    if (requestedRole === "admin") {
        const expectedInviteCode = process.env.ADMIN_INVITE_CODE;
        if (inviteCode === undefined || inviteCode === "") {
            role = "customer";
        } else if (!expectedInviteCode || typeof inviteCode !== "string" || inviteCode !== expectedInviteCode) {
            return res.status(403).json({ message: "Invalid admin invite code" });
        } else {
            role = "admin";
        }
    }

    const userAlreadyExists= await userModel.findOne({
        $or:[
            {username},
            {email}
        ]
    })

    if(userAlreadyExists){
        return res.status(409).json({
            message:"User Already Exists"
        })
    }

    const hash = await bcrypt.hash(password, 10);

    const user= await userModel.create({username,email, password:hash,role})
    const token= jwt.sign({
        id: user._id,
        role: user.role
    },process.env.JWT_SECRET_KEY, { expiresIn: "7d" })

    res.cookie("token",token,cookieOptions)

    res.status(201).json({
        message:"User created sucessfully",
        user: toPublicUser(user),
        token
    })
   } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Internal server error" });
    
   }
}

async function loginUser(req, res) {
    try {
        const { username, email, password } = req.body || {};
        const conditions = [];
        if (typeof username === "string" && username.trim()) {
            conditions.push({ username: username.trim() });
        }
        if (typeof email === "string" && email.trim()) {
            conditions.push({ email: email.trim() });
        }
        if (!conditions.length || typeof password !== "string" || !password) {
            return res.status(400).json({ message: "Email and password are required" });
        }

        const user = await userModel.findOne({ $or: conditions });

        if(!user){
            return res.status(404).json({
                message:"User not found"
            })
        }
        if (!user.password) {
            return res.status(400).json({ message: "Please sign in with Google" })
        }
        const isPasswordValid = await bcrypt.compare(password, user.password);
        if(!isPasswordValid){
            return res.status(401).json({
                message:"Invalid password"
            })
        }

        const token= jwt.sign({
            id: user._id,
            role: user.role
        },process.env.JWT_SECRET_KEY, { expiresIn: "7d" })

        res.cookie("token",token,cookieOptions)

        res.status(200).json({
            message:"User logged in sucessfully",
            user: toPublicUser(user),
            token
        })
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Internal server error" });
    }
}

async function getCurrentUser(req, res) {
    try {
        const user = await userModel.findById(req.user.id).select("-password")
        if (!user) {
            return res.status(401).json({ message: "User session is no longer valid" })
        }

        res.status(200).json({
            user: toPublicUser(user)
        })
    } catch (error) {
        console.error(error)
        res.status(500).json({ message: "Unable to check session" })
    }
}

function logoutUser(req, res) {
    res.clearCookie("token", cookieOptions)
    res.status(200).json({ message: "User logged out successfully" })
}

export { registerUser, loginUser, getCurrentUser, logoutUser, cookieOptions }
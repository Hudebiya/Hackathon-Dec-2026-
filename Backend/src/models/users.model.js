import mongoose from "mongoose"

const configuredSignupRoles = (process.env.ALLOWED_SIGNUP_ROLES || "customer,provider")
    .split(",")
    .map(role => role.trim())
    .filter(Boolean)

export const ALLOWED_SIGNUP_ROLES = new Set(
    configuredSignupRoles.length ? configuredSignupRoles : ["customer", "provider"]
)
export const ROLES = Object.freeze(
    [...new Set(["user", "admin", ...ALLOWED_SIGNUP_ROLES])]
)
export const VALID_ROLES = Object.freeze(
    [...new Set(["user", "customer", "provider", "admin", ...ALLOWED_SIGNUP_ROLES])]
)

const userSchema= new mongoose.Schema({
    username:{
        type: String,
        unique: true,
        required:true
    },
    email:  {
        type: String,
        unique: true,
        required:true
    },
    googleId: {
        type: String,
        unique: true,
        sparse: true
    },
    password: {
        type: String,
        required: function () { return !this.googleId; }
    },
    role:{
        type: String,
        default: "customer",
        enum: VALID_ROLES
    },
    avatar: {
        type: String,
        default: ""
    },
    phone: {
        type: String,
        default: ""
    },
    bio: {
        type: String,
        maxlength: 200,
        default: ""
    },
    location: {
        type: String,
        default: ""
    },
    walletBalance: {
        type: Number,
        default: 0
    },
    cart:[{
        product:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"product",
            required:true
        },
        quantity:{
            type:Number,
            required:true,
            min:1,
            default:1
        }
    }]
}, { timestamps: true })
const userModel = mongoose.model("user",userSchema)
export default userModel
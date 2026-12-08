import jwt from "jsonwebtoken";

function authenticateRequest(req, res, next, includeErrorDetails) {
    const authorization = req.get("Authorization");
    const bearerToken = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
    const token = bearerToken || req.cookies?.token;

    if(!token) {
        return res.status(401).json({ message: "Unauthorized" });
    }

    try{
        req.user = jwt.verify(token, process.env.JWT_SECRET_KEY)
        next()
    }catch(err){
        const response = { message: "Invalid Token" }
        if (includeErrorDetails) response.err = err.message
        res.status(401).json(response)
    }

}

export function authenticateToken(req, res, next) {
    return authenticateRequest(req, res, next, true)
}

export function authenticateAdminToken(req, res, next) {
    return authenticateRequest(req, res, next, false)
}

export function requireAdmin(req,res,next){
    if( req.user.role !== "admin"){
        return res.status(403).json({
            message:"Forbidden"
        })
    }
    next()
}
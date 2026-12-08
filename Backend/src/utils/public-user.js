function toPublicUser(user) {
    return {
        id: user._id.toString(),
        name: user.username,
        username: user.username,
        email: user.email,
        role: user.role,
        avatar: user.avatar || "",
        phone: user.phone || "",
        bio: user.bio || "",
        location: user.location || "",
        createdAt: user.createdAt ?? null
    }
}

export { toPublicUser }

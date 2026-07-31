const jwt = require(
  "jsonwebtoken"
);

const User = require(
  "../models/User"
);

const protect = async (
  req,
  res,
  next
) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith(
      "Bearer"
    )
  ) {
    try {
      token =
        req.headers.authorization.split(
          " "
        )[1];

      const decoded =
        jwt.verify(
          token,
          process.env.JWT_SECRET
        );

      req.user =
        await User.findById(
          decoded.id
        ).select(
          "-password"
        );

      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "User not found, Not Authorized",
        });
      }

      if (req.baseUrl === "/api/interview") {
        console.log("[INTERVIEW] STEP 2 JWT verified.", {
          userId: req.user.id,
          path: req.originalUrl,
        });
      }

      return next();
    } catch (error) {
      if (req.baseUrl === "/api/interview") {
        console.error("[INTERVIEW] STEP 2 JWT verification failed.", {
          path: req.originalUrl,
          message: error.message,
        });
      }
      return res.status(401).json({
        success: false,
        message: "Not Authorized",
      });
    }
  }

  if (!token) {
    if (req.baseUrl === "/api/interview") {
      console.error("[INTERVIEW] STEP 2 JWT missing.", {
        path: req.originalUrl,
      });
    }
    return res.status(401).json({
      success: false,
      message: "No Token",
    });
  }
};

module.exports = {
  protect,
};

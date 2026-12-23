require("dotenv").config();

const express = require("express");
const jwt = require("jsonwebtoken");
const app = express();

app.use(express.json());

let refreshToken = [];

function getAccessTokenAndRefreshTokenGenrate(user) {
  const accessToken = jwt.sign(user, process.env.JWT_SECRET, {
    expiresIn: "30m",
  });
  const refreshToken = jwt.sign(user, process.env.JWT_SECRET, {
    expiresIn: "1d",
  });
  //console.log('Tokens generated Successfully')
  return { access_token: accessToken, refresh_token: refreshToken };
}

app.post("/newAccessTokenUsingRefreshToken", (req, res) => {
  const token = req.body.refreshToken;

  if (refreshToken == null) return res.sendStatus(401);
  if (!refreshToken.includes(token)) return res.sendStatus(403);
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    console.log(err);
    if (err) return res.sendStatus(403);
    //console.log(user);
    const newAccesstoken = getAccessToken({
      name: user.name == null ? null : user.name,
      email: user.email == null ? null : user.email,
      password: user.password == null ? null : user.password,
      role: user.role == null ? null : user.role
    });
    res.json({ access_token: newAccesstoken });
  });
});

function getAccessToken(user) {
  return jwt.sign(user, process.env.JWT_SECRET, { expiresIn: "5m" });
}

function authenticateAccessToken(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (token == null) return res.sendStatus(401);
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    console.log(err);
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
}

app.listen(4000, () => console.log("Token server runs 4000"));

module.exports = {
  refreshToken,
  getAccessTokenAndRefreshTokenGenrate,
  getAccessToken,
  authenticateAccessToken,
};

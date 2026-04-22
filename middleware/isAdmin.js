module.exports.isAdmin = (req, res, next) => {
  if (!req.session || !req.session.user) {
    return res.redirect("/login");
  }

  if (!req.session.user.isAdmin) {
    return res.status(403).send("Access Denied");
  }

  next();
};
const Listing = require("./models/listing");

// ✅ Login check
module.exports.isLoggedIn = (req, res, next) => {
    if (!req.session.user) {

        // 🔥 save original URL
        req.session.redirectUrl = req.originalUrl;

        req.flash("error", "You need to login first to continue");
        return res.redirect("/login");
    }
    next();
};

// ✅ Owner check
module.exports.isOwner = async (req, res, next) => {
    let { id } = req.params;
    let listing = await Listing.findById(id);

    if (!listing.owner.equals(req.session.user._id)) {
        req.flash("error", "You are not the owner!");
        return res.redirect(`/listings/${id}`);
    }

    next();
};

// module.exports.isAdmin = (req, res, next) => {
//   if (!req.session.user || !req.session.user.isAdmin) {
//     req.flash("error", "Access denied!");
//     return res.redirect("/listings");
//   }
//   next();
// };
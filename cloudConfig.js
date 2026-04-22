const cloudinary = require("cloudinary").v2;
const { CloudinaryStorage } = require("multer-storage-cloudinary");

cloudinary.config({
  cloud_name: "dnypdwgx1",
  api_key: "187299493945116",
  api_secret: "D21nFKpogqUepmeOgM5iF6UXLsY",
});

const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: "airbnb_clone",
    allowed_formats: ["jpg", "png", "jpeg"],
  },
});

module.exports = {
  cloudinary,
  storage,
};
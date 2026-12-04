import { uploader } from "../utils/cloudinary.js"


const imageuploader = async (req,res) => {
    const localpath = req.files.pic[0].path
    console.log(localpath)
    const response = await uploader(localpath)
    console.log(response)
    res.json("image uploaded on cloudinary")
}

export {imageuploader}
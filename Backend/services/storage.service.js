import ImageKit from '@imagekit/nodejs';

let client;

function getClient() {
  if (!client) {
    const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
    if (!privateKey) {
      throw new Error("IMAGEKIT_PRIVATE_KEY must be configured to upload product images.");
    }
    client = new ImageKit({ privateKey });
  }
  return client;
}

async function uploadFile(buffer, _originalName, options = {}){
    const response = await getClient().files.upload({
        file: buffer.toString("base64"),
        fileName: options.fileName || 'image'+Date.now()+".jpg",
        folder: options.folder || "products"
      });
      return response
}
export default uploadFile
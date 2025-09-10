// src/routes/files.js
const express = require('express');
const upload = require('../config/multer');
const prisma = require('../config/database');
const { ensureAuthenticated } = require('../middleware/auth');
const { uploadToCloudinary, deleteFromCloudinary } = require('../config/cloudinary');
const fs = require('fs').promises;

const router = express.Router();

// File upload form
// Update the upload route to handle folder navigation better
router.get('/upload', ensureAuthenticated, async (req, res) => {
  try {
    const folderId = req.query.folderId ? parseInt(req.query.folderId) : null;
    let currentFolder = null;

    if (folderId) {
      currentFolder = await prisma.folder.findFirst({
        where: { id: folderId, userId: req.user.id }
      });

      if (!currentFolder) {
        return res.redirect('/files/upload');
      }
    }

    // Get user's folders for selection
    const folders = await prisma.folder.findMany({
      where: { userId: req.user.id },
      orderBy: { name: 'asc' }
    });

    res.render('files/upload', {
      title: 'Upload File',
      folders: folders,
      currentFolder: currentFolder
    });
  } catch (error) {
    console.error('Error fetching folders:', error);
    res.render('files/upload', {
      title: 'Upload File',
      folders: [],
      error: 'Error loading folders'
    });
  }
});

// Process file upload
router.post('/upload', ensureAuthenticated, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.render('files/upload', {
        title: 'Upload File',
        error: 'Please select a file to upload',
        folders: await prisma.folder.findMany({
          where: { userId: req.user.id }
        })
      });
    }

    // Get folderId from form
    const folderId = req.body.folderId ? parseInt(req.body.folderId) : null;

    // Validate folder belongs to user
    if (folderId) {
      const folder = await prisma.folder.findFirst({
        where: { id: folderId, userId: req.user.id }
      });

      if (!folder) {
        // Clean up uploaded file
        await fs.unlink(req.file.path).catch(console.error);
        
        return res.status(400).render('files/upload', {
          title: 'Upload File',
          error: 'Invalid folder selected',
          folders: await prisma.folder.findMany({
            where: { userId: req.user.id }
          })
        });
      }
    }

    try {
      // Upload to Cloudinary
      const cloudinaryResult = await uploadToCloudinary(req.file.path);

      // Create file record in database
      const file = await prisma.file.create({
        data: {
          name: req.file.originalname,
          size: req.file.size,
          path: req.file.path, // Keep local path for temporary reference
          url: cloudinaryResult.secure_url,
          publicId: cloudinaryResult.public_id,
          mimeType: req.file.mimetype,
          userId: req.user.id,
          folderId: folderId
        }
      });

      // Clean up local file after successful cloud upload
      await fs.unlink(req.file.path).catch(console.error);

      res.redirect('/files');

    } catch (cloudError) {
      // Clean up local file if cloud upload fails
      await fs.unlink(req.file.path).catch(console.error);
      throw cloudError;
    }

  } catch (error) {
    console.error('Upload error:', error);
    res.render('files/upload', {
      title: 'Upload File',
      error: 'Error uploading file: ' + error.message,
      folders: await prisma.folder.findMany({
        where: { userId: req.user.id }
      })
    });
  }
});

// List user's files
router.get('/', ensureAuthenticated, async (req, res) => {
  try {
    const files = await prisma.file.findMany({
      where: { userId: req.user.id },
      include: {
        folder: true
      },
      orderBy: { createdAt: 'desc' }
    });

    res.render('files/index', {
      title: 'My Files',
      files: files
    });
  } catch (error) {
    console.error('Error fetching files:', error);
    res.render('files/index', {
      title: 'My Files',
      files: [],
      error: 'Error loading files'
    });
  }
});

// Download file
// Update download route
router.get('/download/:id', ensureAuthenticated, async (req, res) => {
  try {
    const fileId = parseInt(req.params.id);
    
    const file = await prisma.file.findFirst({
      where: { id: fileId, userId: req.user.id }
    });

    if (!file) {
      return res.status(404).send('File not found');
    }

    if (!file.url) {
      return res.status(404).send('File not available for download');
    }

    // Redirect to Cloudinary URL for download
    res.redirect(file.url);
    
  } catch (error) {
    console.error('Download error:', error);
    res.status(500).send('Error downloading file');
  }
});

// View file details
router.get('/view/:id', ensureAuthenticated, async (req, res) => {
  try {
    const fileId = parseInt(req.params.id);
    
    const file = await prisma.file.findFirst({
      where: { id: fileId, userId: req.user.id },
      include: {
        folder: true,
        user: {
          select: { name: true, email: true }
        }
      }
    });

    if (!file) {
      return res.status(404).render('error', {
        title: 'File Not Found',
        error: 'File not found or you do not have permission to view it'
      });
    }

    res.render('files/view', {
      title: 'File Details - ' + file.name,
      file: file
    });
  } catch (error) {
    console.error('File view error:', error);
    res.status(500).render('error', {
      title: 'Error',
      error: 'Error loading file details'
    });
  }
});


// Add file deletion route
router.post('/:id/delete', ensureAuthenticated, async (req, res) => {
  try {
    const fileId = parseInt(req.params.id);
    
    const file = await prisma.file.findFirst({
      where: { id: fileId, userId: req.user.id }
    });

    if (!file) {
      return res.status(404).send('File not found');
    }

    // Delete from Cloudinary if publicId exists
    if (file.publicId) {
      try {
        await deleteFromCloudinary(file.publicId);
      } catch (cloudError) {
        console.error('Cloudinary deletion error:', cloudError);
        // Continue with database deletion even if cloud deletion fails
      }
    }

    // Delete local file if it exists
    if (file.path) {
      await fs.unlink(file.path).catch(console.error);
    }

    // Delete database record
    await prisma.file.delete({
      where: { id: fileId }
    });

    res.redirect('/files');
    
  } catch (error) {
    console.error('Delete error:', error);
    res.status(500).send('Error deleting file');
  }
});


module.exports = router;
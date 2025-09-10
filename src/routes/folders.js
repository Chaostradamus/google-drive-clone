// src/routes/folders.js
const express = require('express');
const prisma = require('../config/database');
const { ensureAuthenticated } = require('../middleware/auth');

const router = express.Router();

// List all folders for the user
router.get('/', ensureAuthenticated, async (req, res) => {
  try {
    const folders = await prisma.folder.findMany({
      where: { userId: req.user.id },
      include: {
        _count: {
          select: {
            files: true,
            children: true
          }
        }
      },
      orderBy: { name: 'asc' }
    });

    res.render('folders/index', {
      title: 'My Folders',
      folders: folders
    });
  } catch (error) {
    console.error('Error fetching folders:', error);
    res.render('folders/index', {
      title: 'My Folders',
      folders: [],
      error: 'Error loading folders'
    });
  }
});

// Create folder form
router.get('/create', ensureAuthenticated, async (req, res) => {
  try {
    const parentId = req.query.parentId ? parseInt(req.query.parentId) : null;
    let parentFolder = null;

    if (parentId) {
      parentFolder = await prisma.folder.findFirst({
        where: { id: parentId, userId: req.user.id }
      });

      if (!parentFolder) {
        return res.redirect('/folders/create');
      }
    }

    // Get all folders for potential parent selection
    const allFolders = await prisma.folder.findMany({
      where: { userId: req.user.id },
      orderBy: { name: 'asc' }
    });

    res.render('folders/create', {
      title: 'Create Folder',
      parentFolder: parentFolder,
      folders: allFolders
    });
  } catch (error) {
    console.error('Error loading create form:', error);
    res.redirect('/folders');
  }
});

// Create folder processing
router.post('/create', ensureAuthenticated, async (req, res) => {
  try {
    const { name, parentId } = req.body;

    // Validate input
    if (!name || name.trim().length === 0) {
      return res.render('folders/create', {
        title: 'Create Folder',
        error: 'Folder name is required',
        name: name,
        parentId: parentId,
        folders: await prisma.folder.findMany({
          where: { userId: req.user.id }
        })
      });
    }

    // Check if folder with same name already exists in same location
    const existingFolder = await prisma.folder.findFirst({
      where: {
        name: name.trim(),
        userId: req.user.id,
        parentId: parentId ? parseInt(parentId) : null
      }
    });

    if (existingFolder) {
      return res.render('folders/create', {
        title: 'Create Folder',
        error: 'A folder with this name already exists in this location',
        name: name,
        parentId: parentId,
        folders: await prisma.folder.findMany({
          where: { userId: req.user.id }
        })
      });
    }

    // Validate parent folder belongs to user
    let parentFolder = null;
    if (parentId) {
      parentFolder = await prisma.folder.findFirst({
        where: { id: parseInt(parentId), userId: req.user.id }
      });

      if (!parentFolder) {
        return res.render('folders/create', {
          title: 'Create Folder',
          error: 'Invalid parent folder',
          name: name,
          parentId: parentId,
          folders: await prisma.folder.findMany({
            where: { userId: req.user.id }
          })
        });
      }
    }

    // Create folder
    const folder = await prisma.folder.create({
      data: {
        name: name.trim(),
        userId: req.user.id,
        parentId: parentId ? parseInt(parentId) : null
      }
    });

    res.redirect('/folders');
  } catch (error) {
    console.error('Error creating folder:', error);
    res.render('folders/create', {
      title: 'Create Folder',
      error: 'Error creating folder',
      name: req.body.name,
      parentId: req.body.parentId,
      folders: await prisma.folder.findMany({
        where: { userId: req.user.id }
      })
    });
  }
});

// View folder details and contents
router.get('/:id', ensureAuthenticated, async (req, res) => {
  try {
    const folderId = parseInt(req.params.id);

    const folder = await prisma.folder.findFirst({
      where: { id: folderId, userId: req.user.id },
      include: {
        files: {
          orderBy: { name: 'asc' }
        },
        children: {
          orderBy: { name: 'asc' }
        },
        parent: true
      }
    });

    if (!folder) {
      return res.status(404).render('error', {
        title: 'Folder Not Found',
        error: 'Folder not found or you do not have permission to view it'
      });
    }

    res.render('folders/view', {
      title: 'Folder - ' + folder.name,
      folder: folder
    });
  } catch (error) {
    console.error('Error viewing folder:', error);
    res.status(500).render('error', {
      title: 'Error',
      error: 'Error loading folder'
    });
  }
});

// Edit folder form
router.get('/:id/edit', ensureAuthenticated, async (req, res) => {
  try {
    const folderId = parseInt(req.params.id);

    const folder = await prisma.folder.findFirst({
      where: { id: folderId, userId: req.user.id }
    });

    if (!folder) {
      return res.status(404).render('error', {
        title: 'Folder Not Found',
        error: 'Folder not found'
      });
    }

    const allFolders = await prisma.folder.findMany({
      where: {
        userId: req.user.id,
        NOT: {
          id: folderId // Exclude current folder from parent options
        }
      },
      orderBy: { name: 'asc' }
    });

    res.render('folders/edit', {
      title: 'Edit Folder',
      folder: folder,
      folders: allFolders
    });
  } catch (error) {
    console.error('Error loading edit form:', error);
    res.redirect('/folders');
  }
});

// Update folder processing
router.post('/:id/edit', ensureAuthenticated, async (req, res) => {
  try {
    const folderId = parseInt(req.params.id);
    const { name, parentId } = req.body;

    // Validate input
    if (!name || name.trim().length === 0) {
      const folder = await prisma.folder.findFirst({
        where: { id: folderId, userId: req.user.id }
      });

      return res.render('folders/edit', {
        title: 'Edit Folder',
        error: 'Folder name is required',
        folder: folder,
        folders: await prisma.folder.findMany({
          where: {
            userId: req.user.id,
            NOT: { id: folderId }
          }
        })
      });
    }

    // Check if folder exists and belongs to user
    const folder = await prisma.folder.findFirst({
      where: { id: folderId, userId: req.user.id }
    });

    if (!folder) {
      return res.status(404).render('error', {
        title: 'Folder Not Found',
        error: 'Folder not found'
      });
    }

    // Check for duplicate name in the same location
    const existingFolder = await prisma.folder.findFirst({
      where: {
        name: name.trim(),
        userId: req.user.id,
        parentId: parentId ? parseInt(parentId) : null,
        NOT: { id: folderId }
      }
    });

    if (existingFolder) {
      return res.render('folders/edit', {
        title: 'Edit Folder',
        error: 'A folder with this name already exists in this location',
        folder: folder,
        folders: await prisma.folder.findMany({
          where: {
            userId: req.user.id,
            NOT: { id: folderId }
          }
        })
      });
    }

    // Validate parent folder (can't be oneself or a child folder)
    if (parentId) {
      const newParentId = parseInt(parentId);
      
      // Check if parent folder exists and belongs to user
      const parentFolder = await prisma.folder.findFirst({
        where: { id: newParentId, userId: req.user.id }
      });

      if (!parentFolder) {
        return res.render('folders/edit', {
          title: 'Edit Folder',
          error: 'Invalid parent folder',
          folder: folder,
          folders: await prisma.folder.findMany({
            where: {
              userId: req.user.id,
              NOT: { id: folderId }
            }
          })
        });
      }

      // Check for circular reference (can't make a folder its own parent/grandparent)
      let currentParentId = newParentId;
      while (currentParentId) {
        if (currentParentId === folderId) {
          return res.render('folders/edit', {
            title: 'Edit Folder',
            error: 'Cannot make a folder a parent of itself or its children',
            folder: folder,
            folders: await prisma.folder.findMany({
              where: {
                userId: req.user.id,
                NOT: { id: folderId }
              }
            })
          });
        }

        const currentParent = await prisma.folder.findUnique({
          where: { id: currentParentId },
          select: { parentId: true }
        });

        currentParentId = currentParent.parentId;
      }
    }

    // Update folder
    await prisma.folder.update({
      where: { id: folderId },
      data: {
        name: name.trim(),
        parentId: parentId ? parseInt(parentId) : null
      }
    });

    res.redirect('/folders/' + folderId);
  } catch (error) {
    console.error('Error updating folder:', error);
    res.render('folders/edit', {
      title: 'Edit Folder',
      error: 'Error updating folder',
      folder: { id: parseInt(req.params.id), name: req.body.name },
      folders: await prisma.folder.findMany({
        where: {
          userId: req.user.id,
          NOT: { id: parseInt(req.params.id) }
        }
      })
    });
  }
});

// Delete folder confirmation
router.get('/:id/delete', ensureAuthenticated, async (req, res) => {
  try {
    const folderId = parseInt(req.params.id);

    const folder = await prisma.folder.findFirst({
      where: { id: folderId, userId: req.user.id },
      include: {
        _count: {
          select: {
            files: true,
            children: true
          }
        }
      }
    });

    if (!folder) {
      return res.status(404).render('error', {
        title: 'Folder Not Found',
        error: 'Folder not found'
      });
    }

    res.render('folders/delete', {
      title: 'Delete Folder',
      folder: folder
    });
  } catch (error) {
    console.error('Error loading delete confirmation:', error);
    res.redirect('/folders');
  }
});

// Delete folder processing
router.post('/:id/delete', ensureAuthenticated, async (req, res) => {
  try {
    const folderId = parseInt(req.params.id);

    // Check if folder exists and belongs to user
    const folder = await prisma.folder.findFirst({
      where: { id: folderId, userId: req.user.id },
      include: {
        _count: {
          select: {
            files: true,
            children: true
          }
        }
      }
    });

    if (!folder) {
      return res.status(404).render('error', {
        title: 'Folder Not Found',
        error: 'Folder not found'
      });
    }

    // Delete folder (Prisma's onDelete: Cascade will handle children and files)
    await prisma.folder.delete({
      where: { id: folderId }
    });

    res.redirect('/folders');
  } catch (error) {
    console.error('Error deleting folder:', error);
    res.redirect('/folders/' + req.params.id);
  }
});

module.exports = router;
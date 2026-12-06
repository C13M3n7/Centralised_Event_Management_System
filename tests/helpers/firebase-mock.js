/**
 * Comprehensive Firebase Mock for E2E Testing
 * This file provides complete Firebase Auth and Firestore mocking
 */

// Mock user data for different user types
const MOCK_USERS = {
  user: {
    uid: 'test-user-uid-123',
    email: 'testuser@gmail.com',
    displayName: 'Test User',
    photoURL: 'https://via.placeholder.com/40?text=U',
    role: 'user',
    type: 'LOYALTY_PROGRAM'
  },
  vendor: {
    uid: 'test-vendor-uid-456',
    email: 'testvendor@gmail.com', 
    displayName: 'Test Vendor',
    photoURL: 'https://via.placeholder.com/40?text=V',
    role: 'vendor',
    type: 'LOYALTY_PROGRAM'
  },
  admin: {
    uid: 'test-admin-uid-789',
    email: 'testadmin@gmail.com',
    displayName: 'Test Admin', 
    photoURL: 'https://via.placeholder.com/40?text=A',
    role: 'admin',
    type: 'LOYALTY_PROGRAM'
  }
};

function createFirebaseMock(userType = 'user') {
  const mockUser = MOCK_USERS[userType];
  
  // Mock Firebase Auth
  const mockAuth = {
    currentUser: null,
    authStateCallbacks: [],
    
    onAuthStateChanged(callback) {
      this.authStateCallbacks.push(callback);
      // Immediately call with current user if exists
      if (this.currentUser) {
        setTimeout(() => callback(this.currentUser), 10);
      }
      return () => {
        const index = this.authStateCallbacks.indexOf(callback);
        if (index > -1) this.authStateCallbacks.splice(index, 1);
      };
    },
    
    signOut() {
      this.currentUser = null;
      this.authStateCallbacks.forEach(callback => callback(null));
      return Promise.resolve();
    },
    
    setPersistence() {
      return Promise.resolve();
    }
  };

  // Mock Google Auth Provider
  const mockGoogleProvider = {
    setCustomParameters() {
      return this;
    }
  };

  // Mock signInWithPopup function
  const mockSignInWithPopup = async (auth, provider) => {
    // Simulate loading time
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Set the current user
    auth.currentUser = mockUser;
    
    // Trigger auth state change
    auth.authStateCallbacks.forEach(callback => {
      setTimeout(() => callback(mockUser), 10);
    });
    
    return {
      user: mockUser,
      credential: null,
      operationType: 'signIn'
    };
  };

  // Mock Firestore
  const mockFirestore = {
    collection(path) {
      return {
        doc(id) {
          return {
            get() {
              // Return user document based on path and ID
              if (path === 'users') {
                return Promise.resolve({
                  exists: () => true,
                  id: id || mockUser.uid,
                  data: () => ({
                    email: mockUser.email,
                    role: mockUser.role,
                    type: mockUser.type,
                    profileComplete: true,
                    authMethod: 'GOOGLE',
                    verified: true,
                    lastLogin: new Date().toISOString()
                  })
                });
              }
              return Promise.resolve({
                exists: () => false,
                data: () => null
              });
            },
            
            set(data, options) {
              console.log(`Mock Firestore set: ${path}/${id}`, data);
              return Promise.resolve();
            }
          };
        },
        
        where(field, op, value) {
          return {
            get() {
              // Mock query results based on user type
              if (field === 'email' && value === mockUser.email) {
                return Promise.resolve({
                  empty: false,
                  docs: [{
                    id: mockUser.uid,
                    data: () => ({
                      email: mockUser.email,
                      role: mockUser.role,
                      type: mockUser.type
                    }),
                    ref: {
                      parent: {
                        parent: { id: 'test-event-id' }
                      }
                    }
                  }]
                });
              }
              
              return Promise.resolve({
                empty: true,
                docs: []
              });
            }
          };
        }
      };
    },
    
    doc(path) {
      return {
        get() {
          const pathParts = path.split('/');
          if (pathParts[0] === 'users' && pathParts[1] === mockUser.uid) {
            return Promise.resolve({
              exists: () => true,
              id: mockUser.uid,
              data: () => ({
                email: mockUser.email,
                role: mockUser.role,
                type: mockUser.type,
                profileComplete: true
              })
            });
          }
          
          return Promise.resolve({
            exists: () => false,
            data: () => null
          });
        },
        
        set(data, options) {
          console.log(`Mock Firestore doc set: ${path}`, data);
          return Promise.resolve();
        }
      };
    },
    
    query() {
      return {};
    },
    
    where() {
      return {};
    },
    
    getDocs() {
      return Promise.resolve({
        empty: true,
        docs: []
      });
    },
    
    collectionGroup(path) {
      return {
        where(field, op, value) {
          return {
            get() {
              // Mock collection group queries
              if (path === 'vendors' && userType === 'vendor') {
                return Promise.resolve({
                  empty: false,
                  docs: [{
                    id: 'test-vendor-doc-id',
                    data: () => ({
                      contactEmail: mockUser.email,
                      status: 'approved'
                    }),
                    ref: {
                      parent: {
                        parent: { id: 'test-event-id' }
                      }
                    }
                  }]
                });
              }
              
              return Promise.resolve({
                empty: true,
                docs: []
              });
            }
          };
        }
      };
    }
  };

  // Mock other Firebase services
  const mockStorage = {
    ref() {
      return {
        uploadBytes() {
          return Promise.resolve({});
        },
        getDownloadURL() {
          return Promise.resolve('https://mock-image-url.com/image.jpg');
        }
      };
    }
  };

  const mockFunctions = {};

  // Return all mocks
  return {
    auth: mockAuth,
    firestore: mockFirestore,
    storage: mockStorage,
    functions: mockFunctions,
    googleProvider: mockGoogleProvider,
    signInWithPopup: mockSignInWithPopup,
    GoogleAuthProvider: function() { return mockGoogleProvider; }
  };
}

// Export for use in tests
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createFirebaseMock, MOCK_USERS };
}

// Global setup for browser environment
if (typeof window !== 'undefined') {
  window.createFirebaseMock = createFirebaseMock;
  window.MOCK_USERS = MOCK_USERS;
}
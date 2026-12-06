// functions/lib/notification/adminAnnouncement.js

const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const admin = require('firebase-admin');

if (!admin.apps.length) {
  admin.initializeApp();
}

// Helper function to send announcement email
async function sendAnnouncementEmail(params) {
  const { email, userName, title, message, category, isUrgent, announcementId } = params;
  const db = admin.firestore();
  
  try {
    // Validate email format
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Invalid email address format');
    }
    
    // Check for existing announcement email TO THIS SPECIFIC USER
    // We need to check both announcementId AND recipient email
    const existingEmailsQuery = await db.collection('emails')
      .where('metadata.announcementId', '==', announcementId)
      .where('metadata.type', '==', 'announcement')
      .where('metadata.recipientEmail', '==', email)
      .get();
    
    if (!existingEmailsQuery.empty) {
      console.log(`Email already sent for announcement ${announcementId} to ${email}`);
      return;
    }
    
    // Determine clean subject based on category (NO REDUNDANT TEXT)
    let subject = '';
    switch (category) {
      case 'system':
        subject = `🔧 ${title}`;
        break;
      case 'maintenance':
        subject = `⚠️ ${title}`;
        break;
      case 'security':
        subject = `🔒 ${title}`;
        break;
      case 'urgent':
        subject = `🚨 ${title}`;
        break;
      case 'promotion':
        subject = `🎉 ${title}`;
        break;
      default:
        subject = `📢 ${title}`;
    }
    
    if (isUrgent && category !== 'urgent') {
      subject = `🚨 URGENT: ${title}`;
    }
    
    // Create email document
    const emailRef = db.collection('emails').doc();
    const emailDoc = {
      to: [{ email: email, name: userName }],
      from: {
        email: 'no-reply@cityservicesevent.com',
        name: 'City Services Event'
      },
      subject: subject,
      html: generateAnnouncementEmailHtml({ userName, title, message, category, isUrgent }),
      text: generateAnnouncementEmailText({ userName, title, message, category, isUrgent }),
      metadata: {
        type: 'announcement',
        announcementId: announcementId,
        recipientEmail: email, // Add recipient email for duplicate checking
        category: category,
        isUrgent: isUrgent,
        sentAt: admin.firestore.FieldValue.serverTimestamp()
      },
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    };
    
    await emailRef.set(emailDoc);
    console.log(`Announcement email queued for ${email} with subject: ${subject}`);
    
  } catch (error) {
    console.error(`Failed to send announcement email to ${email}:`, error);
    throw error;
  }
}

function generateAnnouncementEmailHtml(params) {
  const { userName, title, message, category, isUrgent } = params;
  
  // Determine category-specific styling
  let categoryColor = '#3b82f6';
  let categoryIcon = '📢';
  let categoryBg = '#eff6ff';
  
  switch (category) {
    case 'system':
      categoryColor = '#7c3aed';
      categoryIcon = '🔧';
      categoryBg = '#f3e8ff';
      break;
    case 'maintenance':
      categoryColor = '#f59e0b';
      categoryIcon = '⚠️';
      categoryBg = '#fffbeb';
      break;
    case 'security':
      categoryColor = '#dc2626';
      categoryIcon = '🔒';
      categoryBg = '#fef2f2';
      break;
    case 'urgent':
      categoryColor = '#dc2626';
      categoryIcon = '🚨';
      categoryBg = '#fee2e2';
      break;
    case 'promotion':
      categoryColor = '#16a34a';
      categoryIcon = '🎉';
      categoryBg = '#dcfce7';
      break;
  }
  
  if (isUrgent) {
    categoryColor = '#dc2626';
    categoryIcon = '🚨';
    categoryBg = '#fee2e2';
  }
  
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: white; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
      <div style="background: ${categoryBg}; padding: 20px; text-align: center; border-bottom: 3px solid ${categoryColor};">
        <h1 style="color: ${categoryColor}; margin: 0; font-size: 24px;">${categoryIcon} ${isUrgent ? 'URGENT' : title}</h1>
        <p style="margin: 8px 0 0 0; font-size: 14px; color: #6b7280; text-transform: uppercase; font-weight: 600; letter-spacing: 1px;">${category.replace('_', ' ')}</p>
      </div>
      
      <div style="padding: 30px 20px;">
        ${!isUrgent ? `<h2 style="color: ${categoryColor}; margin: 0 0 16px 0; font-size: 20px; line-height: 1.3;">${title}</h2>` : ''}
        
        <p style="margin-bottom: 20px; color: #333;">Hi <strong>${userName}</strong>,</p>
        
        <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid ${categoryColor};">
          <div style="color: #374151; line-height: 1.6; white-space: pre-wrap;">${message}</div>
        </div>
        
        ${isUrgent ? `
        <div style="background-color: #fee2e2; border: 1px solid #f87171; padding: 16px; border-radius: 8px; margin: 20px 0;">
          <div style="display: flex; align-items: center;">
            <span style="color: #dc2626; font-weight: bold; font-size: 14px;">🚨 This is an urgent announcement that requires immediate attention.</span>
          </div>
        </div>
        ` : ''}
        
        <div style="text-align: center; margin: 24px 0;">
          <a href="https://www.cityservicesevent.com/" style="display: inline-block; background-color: ${categoryColor}; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 14px;">🌐 Visit Our Website</a>
        </div>
        
        <div style="border-top: 1px solid #e5e7eb; padding-top: 20px; text-align: center; color: #6b7280; font-size: 12px;">
          <p>If you have any questions, please don't hesitate to contact us.</p>
          <p>Contact us at support@cityservicesevent.com</p>
          <p>Thank you for choosing City Services Event!</p>
        </div>
      </div>
    </div>
  `;
}

function generateAnnouncementEmailText(params) {
  const { userName, title, message, category, isUrgent } = params;
  
  return `
${isUrgent ? '🚨 URGENT ANNOUNCEMENT' : title}

Category: ${category.replace('_', ' ').toUpperCase()}

Hi ${userName},

${message}

${isUrgent ? '🚨 This is an urgent announcement that requires immediate attention.' : ''}

If you have any questions, please don't hesitate to contact us.
Contact us at support@cityservicesevent.com
Thank you for choosing City Services Event!

Visit our website: https://www.cityservicesevent.com/
`;
}

// Cloud Function: Trigger on new admin announcement
exports.sendAdminAnnouncement = onDocumentCreated('admin_notifications/{notificationId}', async (event) => {
  const snap = event.data;
  if (!snap) return null;
  
  const announcement = snap.data();
  const notificationId = event.params.notificationId;
  
  if (announcement.type !== 'announcement') {
    console.log('Skipping non-announcement notification');
    return null;
  }

  try {
    const db = admin.firestore();
    let targetUsers = [];

    // Get target dashboards (new multi-select approach)
    const { targetDashboards } = announcement;
    
    if (!targetDashboards || targetDashboards.length === 0) {
      console.log('No target dashboards specified');
      return null;
    }

    // Determine which user types to target based on selected dashboards
    const shouldTargetUsers = targetDashboards.includes('user-dashboard');
    const shouldTargetVendors = targetDashboards.includes('vendor-dashboard');
    const shouldTargetAdmins = targetDashboards.includes('admin-dashboard');
    
    if (shouldTargetUsers) {
      // Get only regular users with type "LOYALTY_PROGRAM" or "EVENT_REGISTRATION"
      const usersQuery = db.collection('users');
      const usersSnapshot = await usersQuery.get();
      
      console.log(`\n=== USER TARGETING DEBUG ===`);
      console.log(`Scanning ${usersSnapshot.docs.length} users from database`);
      
      let loyaltyCount = 0;
      let eventCount = 0;
      let excludedCount = 0;
      let noTypeCount = 0;
      
      usersSnapshot.docs.forEach(doc => {
        const userData = doc.data();
        
        // Check if user type is LOYALTY_PROGRAM or EVENT_REGISTRATION
        const isLoyaltyUser = userData.type === 'LOYALTY_PROGRAM';
        const isEventUser = userData.type === 'EVENT_REGISTRATION';
        const isValidUserType = isLoyaltyUser || isEventUser;
        
        // Exclude admins and vendors
        const isAdmin = userData.admin === true || 
                       userData.role === 'admin' || 
                       userData.role === 'super-admin' ||
                       userData.superAdmin === true;
        const isVendor = userData.role === 'vendor';
        
        // Detailed logging
        if (userData.email) {
          console.log(`\n📧 Email: ${userData.email}`);
          console.log(`   - type field: "${userData.type}"`);
          console.log(`   - isLoyaltyUser: ${isLoyaltyUser}`);
          console.log(`   - isEventUser: ${isEventUser}`);
          console.log(`   - isValidUserType: ${isValidUserType}`);
          console.log(`   - isAdmin: ${isAdmin}`);
          console.log(`   - isVendor: ${isVendor}`);
          console.log(`   - loyaltyMember: ${userData.loyaltyMember}`);
          
          if (!userData.type) {
            noTypeCount++;
            console.log(`   ⚠️  NO TYPE FIELD SET`);
          }
        }
        
        // Only add users with valid type who are not admins or vendors
        if (userData.email && isValidUserType && !isAdmin && !isVendor) {
          targetUsers.push({ 
            id: doc.id, 
            token: userData.fcmToken || null, // FCM token optional
            type: 'user',
            email: userData.email,
            name: userData.firstName ? `${userData.firstName} ${userData.lastName}` : userData.name || userData.fullName || 'User'
          });
          
          if (isLoyaltyUser) {
            loyaltyCount++;
            console.log(`   ✅ ADDED as LOYALTY user`);
          }
          if (isEventUser) {
            eventCount++;
            console.log(`   ✅ ADDED as EVENT user`);
          }
        } else if (userData.email) {
          excludedCount++;
          console.log(`   ❌ EXCLUDED - Admin/Vendor/Invalid Type`);
        }
      });
      
      console.log(`\n=== SUMMARY ===`);
      console.log(`Loyalty users added: ${loyaltyCount}`);
      console.log(`Event users added: ${eventCount}`);
      console.log(`Users excluded: ${excludedCount}`);
      console.log(`Users with no type: ${noTypeCount}`);
      console.log(`Total users added to target list: ${targetUsers.length}`);
      console.log(`===================\n`);
    }
    
    if (shouldTargetVendors) {
      // Get all vendors (for both push and email)
      const vendorsQuery = db.collection('vendors');
      const vendorsSnapshot = await vendorsQuery.get();
      
      vendorsSnapshot.docs.forEach(doc => {
        const vendorData = doc.data();
        // Add all vendors with email addresses, FCM token is optional
        if (vendorData.email) {
          targetUsers.push({ 
            id: doc.id, 
            token: vendorData.fcmToken || null, // FCM token optional
            type: 'vendor',
            email: vendorData.email,
            name: vendorData.businessName || vendorData.name || 'Vendor'
          });
        }
      });
    }
    
    if (shouldTargetAdmins) {
      // Get all admin users (for both push and email)
      const adminsQuery = db.collection('users');
      const adminsSnapshot = await adminsQuery.get();
      
      adminsSnapshot.docs.forEach(doc => {
        const adminData = doc.data();
        // Check for all possible admin indicators
        const isAdmin = adminData.admin === true || 
                       adminData.role === 'admin' || 
                       adminData.role === 'super-admin' ||
                       adminData.superAdmin === true;
        
        // Add all admins with email addresses, FCM token is optional
        if (adminData.email && isAdmin) {
          targetUsers.push({ 
            id: doc.id, 
            token: adminData.fcmToken || null, // FCM token optional
            type: 'admin',
            email: adminData.email,
            name: adminData.firstName ? `${adminData.firstName} ${adminData.lastName}` : adminData.name || adminData.fullName || 'Admin'
          });
        }
      });
    }

    // Remove duplicates based on email
    const uniqueUsers = targetUsers.filter((user, index, self) => 
      index === self.findIndex(u => u.email === user.email)
    );
    targetUsers = uniqueUsers;

    console.log(`Found ${targetUsers.length} unique target users. FCM tokens: ${targetUsers.filter(u => u.token).length}`);

    if (targetUsers.length === 0) {
      console.log('No target users found');
      return null;
    }

    const { deliveryMethod, category = 'general' } = announcement;
    let pushSent = 0;
    let pushFailed = 0;
    let emailsSent = 0;
    let emailsFailed = 0;

    // Send push notifications (if not email_only)
    if (deliveryMethod !== 'email_only') {
      // Get category-specific icon and clean title
      let categoryIcon = '📢';
      switch (category) {
        case 'urgent': categoryIcon = '🚨'; break;
        case 'maintenance': categoryIcon = '⚠️'; break;
        case 'security': categoryIcon = '🔒'; break;
        case 'promotion': categoryIcon = '🎉'; break;
        case 'system': categoryIcon = '🔧'; break;
        default: categoryIcon = '📢';
      }
      
      // Clean notification content for mobile display
      const cleanTitle = announcement.isUrgent ? 
        `🚨 ${announcement.title}` : 
        `${categoryIcon} ${announcement.title}`;
      
      // Limit body text to prevent mobile overcrowding (max 120 chars)
      const cleanBody = announcement.message.length > 120 ? 
        `${announcement.message.substring(0, 117)}...` : 
        announcement.message;
      
      const notificationPayload = {
        title: cleanTitle,
        body: cleanBody,
      };

      // Only send to users who have FCM tokens
      const usersWithTokens = targetUsers.filter(user => user.token);
      
      for (const user of usersWithTokens) {
        try {
          await admin.messaging().send({
            token: user.token,
            notification: notificationPayload,
            data: {
              type: 'admin_announcement',
              notificationId: notificationId,
              isUrgent: announcement.isUrgent.toString(),
              targetDashboards: targetDashboards.join(','),
              category: category,
              // Add clean data for notification handling
              clickAction: 'https://www.cityservicesevent.com/user-dashboard',
              sound: announcement.isUrgent ? 'urgent' : 'default'
            },
            // Add Android-specific settings for better display
            android: {
              priority: announcement.isUrgent ? 'high' : 'normal',
              notification: {
                channelId: category,
                tag: `announcement_${category}`,
                sound: announcement.isUrgent ? 'urgent' : 'default'
              }
            },
            // Add iOS-specific settings
            apns: {
              payload: {
                aps: {
                  category: `announcement_${category}`,
                  sound: announcement.isUrgent ? 'urgent.aiff' : 'default'
                }
              }
            }
          });

          pushSent++;
        } catch (error) {
          console.error(`Failed to send push to token ${user.token}:`, error);
          pushFailed++;
        }
      }
    }

    // Send emails (if not push_only)
    if (deliveryMethod !== 'push_only') {
      for (const user of targetUsers) {
        if (user.email) {
          try {
            await sendAnnouncementEmail({
              email: user.email,
              userName: user.name,
              title: announcement.title,
              message: announcement.message,
              category: category,
              isUrgent: announcement.isUrgent,
              announcementId: notificationId
            });
            
            emailsSent++;
          } catch (error) {
            console.error(`Failed to send email to ${user.email}:`, error);
            emailsFailed++;
          }
        }
      }
    }

    // Create user notification records (only for push notifications, not email-only)
    // These records appear in the dashboard notification bell
    if (deliveryMethod !== 'email_only') {
      const batch = db.batch();
      
      targetUsers.forEach(user => {
        targetDashboards.forEach(dashboard => {
          const userNotificationRef = db.collection('user_notifications').doc();
          batch.set(userNotificationRef, {
            userId: user.id,
            userType: user.type,
            title: announcement.title,
            message: announcement.message,
            type: 'admin_announcement',
            targetDashboard: dashboard,
            isUrgent: announcement.isUrgent,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            read: false,
            adminNotificationId: notificationId
          });
        });
      });
      
      await batch.commit();
      console.log(`Created ${targetUsers.length * targetDashboards.length} user notification records`);
    } else {
      console.log('Skipping user notification records creation (email_only mode)');
    }

    // Update announcement with delivery stats
    await db.collection('admin_notifications').doc(notificationId).update({
      deliveryStats: {
        pushSent: pushSent,
        pushFailed: pushFailed,
        pushTargeted: targetUsers.filter(u => u.token).length,
        emailsSent: emailsSent,
        emailsFailed: emailsFailed,
        emailsTargeted: targetUsers.filter(u => u.email).length,
        totalTargeted: targetUsers.length,
        deliveryMethod: deliveryMethod,
        sentAt: admin.firestore.FieldValue.serverTimestamp()
      }
    });

    console.log(`Announcement ${notificationId} delivered: ${pushSent} push notifications, ${emailsSent} emails`);

  } catch (error) {
    console.error('Error processing admin announcement:', error);
    
    // Update announcement with error status
    try {
      await admin.firestore().collection('admin_notifications').doc(notificationId).update({
        deliveryError: error.message,
        deliveryErrorAt: admin.firestore.FieldValue.serverTimestamp()
      });
    } catch (updateError) {
      console.error('Failed to update error status:', updateError);
    }
  }
});
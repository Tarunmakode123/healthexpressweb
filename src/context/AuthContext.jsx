import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

const AuthContext = createContext();

const DEFAULT_ACCESS_PROFILE = {
  authenticated: false,
  is_admin: false,
  is_operations_staff: false,
  is_phlebotomist: false,
  phlebotomist_id: null,
  roles: [],
  permissions: [],
  vendor_memberships: [],
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [accessProfile, setAccessProfile] = useState(DEFAULT_ACCESS_PROFILE);
  const [isLoading, setIsLoading] = useState(true);

  const loadAccessProfile = async (authUserId) => {
    if (!isSupabaseConfigured || !supabase || !authUserId) {
      setAccessProfile(DEFAULT_ACCESS_PROFILE);
      return DEFAULT_ACCESS_PROFILE;
    }

    try {
      const { data, error } = await supabase.rpc('get_my_access_profile');
      if (!error && data && typeof data === 'object') {
        const normalized = {
          authenticated: Boolean(data.authenticated ?? true),
          is_admin: Boolean(data.is_admin),
          is_operations_staff: Boolean(data.is_operations_staff),
          is_phlebotomist: Boolean(data.is_phlebotomist),
          phlebotomist_id: data.phlebotomist_id || null,
          roles: Array.isArray(data.roles) ? data.roles : [],
          permissions: Array.isArray(data.permissions) ? data.permissions : [],
          vendor_memberships: Array.isArray(data.vendor_memberships) ? data.vendor_memberships : [],
        };
        setAccessProfile(normalized);
        return normalized;
      }

      // Graceful fallback before Phase 1 SQL migration is executed
      const [{ data: patAdmin }, { data: phlebRow }] = await Promise.all([
        supabase.from('patients').select('is_admin').eq('user_id', authUserId).maybeSingle(),
        supabase.from('phlebotomists').select('id').eq('user_id', authUserId).eq('is_active', true).maybeSingle(),
      ]);

      const isAdminFallback = Boolean(patAdmin?.is_admin);
      const isPhlebFallback = Boolean(phlebRow?.id);
      const fallbackRoles = [];
      if (isAdminFallback) fallbackRoles.push('SUPER_ADMIN');
      if (isPhlebFallback) fallbackRoles.push('PHLEBOTOMIST');

      const fallbackProfile = {
        ...DEFAULT_ACCESS_PROFILE,
        authenticated: true,
        is_admin: isAdminFallback,
        is_operations_staff: isAdminFallback,
        is_phlebotomist: isPhlebFallback,
        phlebotomist_id: phlebRow?.id || null,
        roles: fallbackRoles,
        permissions: isAdminFallback ? ['*'] : [],
      };
      setAccessProfile(fallbackProfile);
      return fallbackProfile;
    } catch {
      setAccessProfile(DEFAULT_ACCESS_PROFILE);
      return DEFAULT_ACCESS_PROFILE;
    }
  };

  // Invoke zero-argument SECURITY DEFINER RPC to securely link guest records using server-derived phone
  const linkGuestRecords = async () => {
    if (!isSupabaseConfigured || !supabase) return;

    try {
      const { data: { session: activeSession } } = await supabase.auth.getSession();
      if (!activeSession?.user) return;

      // Only invoke phone-based guest record linking when the user has a verified phone
      if (activeSession.user.phone) {
        const { error } = await supabase.rpc('link_guest_records_on_otp_login');
        if (error) {
          console.warn('Guest record linking notice:', error.message);
        }
      }

      // Automatically claim idempotent signup reward for patient
      const { data: patient } = await supabase
        .from('patients')
        .select('id')
        .eq('user_id', activeSession.user.id)
        .maybeSingle();

      if (patient?.id) {
        await supabase.rpc('claim_signup_reward_atomic', { p_patient_id: patient.id });
      }
    } catch (err) {
      console.warn('Guest record linking exception:', err);
    }
  };

  useEffect(() => {
    let subscription = null;

    async function initAuth() {
      if (isSupabaseConfigured && supabase) {
        try {
          const { data: { session: currentSession } } = await supabase.auth.getSession();
          setSession(currentSession);
          if (currentSession?.user) {
            const authUser = currentSession.user;
            await linkGuestRecords();

            // Fetch patient record for authentic full_name
            const { data: patRec } = await supabase
              .from('patients')
              .select('full_name, phone_e164')
              .eq('user_id', authUser.id)
              .maybeSingle();

            const resolvedName = patRec?.full_name || authUser.user_metadata?.full_name || authUser.user_metadata?.name || null;

            const mappedUser = {
              id: authUser.id,
              name: resolvedName,
              email: authUser.email || '',
              phone: authUser.phone || patRec?.phone_e164 || authUser.user_metadata?.phone || '',
              authType: authUser.phone ? 'phone' : 'email',
              createdAt: authUser.created_at
            };
            setUser(mappedUser);
            await loadAccessProfile(authUser.id);
          }
        } catch (e) {
          console.error('Error fetching Supabase auth session:', e);
        }

        // Listen for realtime auth state changes
        const { data: authListener } = supabase.auth.onAuthStateChange(async (event, newSession) => {
          setSession(newSession);
          if (newSession?.user) {
            const authUser = newSession.user;
            if (event === 'SIGNED_IN') {
              await linkGuestRecords();
            }

            const { data: patRec } = await supabase
              .from('patients')
              .select('full_name, phone_e164')
              .eq('user_id', authUser.id)
              .maybeSingle();

            const resolvedName = patRec?.full_name || authUser.user_metadata?.full_name || authUser.user_metadata?.name || null;

            const mappedUser = {
              id: authUser.id,
              name: resolvedName,
              email: authUser.email || '',
              phone: authUser.phone || patRec?.phone_e164 || authUser.user_metadata?.phone || '',
              authType: authUser.phone ? 'phone' : 'email',
              createdAt: authUser.created_at
            };
            setUser(mappedUser);
            localStorage.setItem('health_express_user', JSON.stringify(mappedUser));
            await loadAccessProfile(authUser.id);
          } else if (event === 'SIGNED_OUT') {
            setUser(null);
            setSession(null);
            setAccessProfile(DEFAULT_ACCESS_PROFILE);
            localStorage.removeItem('health_express_user');
          }
        });
        subscription = authListener.subscription;
      } else {
        // Local Demo fallback
        try {
          const savedUser = localStorage.getItem('health_express_user');
          if (savedUser) {
            setUser(JSON.parse(savedUser));
          }
        } catch (e) {
          console.error('Failed to parse local auth state:', e);
        }
      }
      setIsLoading(false);
    }

    initAuth();

    return () => {
      if (subscription) subscription.unsubscribe();
    };
  }, []);

  const login = (userData) => {
    setUser(userData);
    localStorage.setItem('health_express_user', JSON.stringify(userData));
    linkGuestRecords();
  };

  const signup = (userData) => {
    setUser(userData);
    localStorage.setItem('health_express_user', JSON.stringify(userData));
    linkGuestRecords();
  };

  const logout = async () => {
    try {
      const { logAnalyticsEvent } = await import('../utils/analytics.js');
      await logAnalyticsEvent('LOGOUT', { userId: user?.id || null });
    } catch (e) {
      // Non-blocking catch
    }

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.auth.signOut();
      } catch (e) {
        console.error('Error signing out from Supabase Auth:', e);
      }
    }
    setUser(null);
    setSession(null);
    setAccessProfile(DEFAULT_ACCESS_PROFILE);
    localStorage.removeItem('health_express_user');
  };

  const roles = accessProfile.roles || [];
  const permissions = accessProfile.permissions || [];
  const vendorMemberships = accessProfile.vendor_memberships || [];
  const isAdmin = Boolean(accessProfile.is_admin || roles.includes('SUPER_ADMIN'));
  const isOperationsStaff = Boolean(
    isAdmin || accessProfile.is_operations_staff || roles.includes('OPS_DISPATCHER')
  );
  const isPhlebotomist = Boolean(accessProfile.is_phlebotomist || roles.includes('PHLEBOTOMIST'));
  const isVendorMember = vendorMemberships.length > 0;
  const hasInternalStaffRole = roles.some((r) =>
    ['SUPER_ADMIN', 'OPS_DISPATCHER', 'ONBOARDING_REVIEWER', 'FINANCE_MANAGER', 'SUPPORT_AGENT'].includes(r)
  );

  const primaryRole = isAdmin
    ? 'admin'
    : isOperationsStaff
    ? 'operations'
    : hasInternalStaffRole
    ? 'staff'
    : isPhlebotomist
    ? 'phlebotomist'
    : isVendorMember
    ? 'vendor'
    : 'customer';

  const hasPermission = (permissionCode) => {
    if (!permissionCode) return true;
    if (isAdmin || permissions.includes('*')) return true;
    return permissions.includes(permissionCode);
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      session,
      isLoggedIn: !!user, 
      isLoading, 
      role: primaryRole,
      roles,
      permissions,
      vendorMemberships,
      accessProfile,
      isAdmin,
      isOperationsStaff,
      isPhlebotomist,
      isVendorMember,
      hasInternalStaffRole,
      hasPermission,
      refreshAccessProfile: () => loadAccessProfile(session?.user?.id),
      login, 
      signup, 
      logout,
      linkGuestRecords 
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

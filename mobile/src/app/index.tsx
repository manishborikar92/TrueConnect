import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  SafeAreaView,
  Switch,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  StatusBar,
  Alert,
  ScrollView,
} from 'react-native';
import { Image } from 'expo-image';
import { Colors, Spacing } from '@/constants/theme';
import { useColorScheme } from 'react-native';

// ─── API helper ─────────────────────────────────────────────────────────────
const getApiUrl = () => {
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000/api';
  return 'http://127.0.0.1:8000/api';
};

// ─── Types ───────────────────────────────────────────────────────────────────
interface UserObj {
  id: number;
  name: string;
  email: string;
  avatar_url: string | null;
}

interface PostObj {
  id: number;
  user_id: number;
  content: string;
  image_url: string | null;
  authenticity_score: number;
  is_polished: boolean;
  created_at: string;
  author: {
    id: number;
    name: string;
    avatar_url: string | null;
  };
  ranking_score?: number;
  similarity?: number;
  local_reaction?: string;
  local_views?: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function timeAgo(dateStr: string): string {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function avatarUri(name: string, url: string | null): string {
  return url || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`;
}

// ─── Component ───────────────────────────────────────────────────────────────
export default function HomeScreen() {
  const scheme = useColorScheme();
  const theme = Colors[scheme === 'unspecified' || !scheme ? 'dark' : scheme];

  // Auth state
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserObj | null>(null);
  const [email, setEmail] = useState('manish@trueconnect.com');
  const [password, setPassword] = useState('password');
  const [loggingIn, setLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Feed / Search state
  const [posts, setPosts] = useState<PostObj[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  // Create post state
  const [postContent, setPostContent] = useState('');
  const [postImageUrl, setPostImageUrl] = useState('');
  const [postIsPolished, setPostIsPolished] = useState(false);
  const [creatingPost, setCreatingPost] = useState(false);
  const [showComposer, setShowComposer] = useState(false);

  // Reaction / HUD state
  const [activeReactionPostId, setActiveReactionPostId] = useState<number | null>(null);
  const [hudMessage, setHudMessage] = useState<string | null>(null);

  const showHUD = (msg: string) => {
    setHudMessage(msg);
    setTimeout(() => setHudMessage(prev => (prev === msg ? null : prev)), 2500);
  };

  // ── Auth handlers ──────────────────────────────────────────────────────────
  const handleLogin = async () => {
    setLoggingIn(true);
    setAuthError(null);
    try {
      const res = await fetch(`${getApiUrl()}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (res.ok) {
        setToken(data.access_token);
        setCurrentUser(data.user);
        showHUD(`Welcome, ${data.user.name}!`);
      } else {
        setAuthError(data.message || 'Invalid email or password.');
      }
    } catch {
      setAuthError('Connection error. Is the backend running?');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    if (!token) return;
    try {
      await fetch(`${getApiUrl()}/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
    } catch { /* ignore */ } finally {
      setToken(null);
      setCurrentUser(null);
      setPosts([]);
      setSearchQuery('');
      setIsSearching(false);
    }
  };

  const checkAuthFailure = useCallback((status: number) => {
    if (status === 401) {
      setToken(null);
      setCurrentUser(null);
      setPosts([]);
      setSearchQuery('');
      setIsSearching(false);
      showHUD('Session expired. Please log in again.');
      return true;
    }
    return false;
  }, []);

  // ── Feed handlers ──────────────────────────────────────────────────────────
  const fetchFeed = useCallback(async (pageNum: number, isRefresh = false) => {
    if (!token) return;
    if (pageNum === 1) {
      isRefresh ? setRefreshing(true) : setLoading(true);
    }
    setFeedError(null);
    try {
      const res = await fetch(`${getApiUrl()}/feed?page=${pageNum}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      if (checkAuthFailure(res.status)) return;
      const data = await res.json();
      if (res.ok) {
        const fetched: PostObj[] = data.data || [];
        setPosts(prev => (pageNum === 1 ? fetched : [...prev, ...fetched]));
        setPage(data.current_page);
        setHasMore(data.current_page < data.last_page);
      } else {
        setFeedError('Failed to load feed.');
      }
    } catch {
      setFeedError('Network error. Check backend connection.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, checkAuthFailure]);

  const handleSearch = async () => {
    if (!token) return;
    if (!searchQuery.trim()) { setIsSearching(false); fetchFeed(1); return; }
    setLoading(true);
    setFeedError(null);
    setIsSearching(true);
    try {
      const res = await fetch(`${getApiUrl()}/search?q=${encodeURIComponent(searchQuery)}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      if (checkAuthFailure(res.status)) return;
      const data = await res.json();
      if (res.ok) { setPosts(data.results || []); setHasMore(false); }
      else setFeedError('Search failed.');
    } catch {
      setFeedError('Search network error.');
    } finally {
      setLoading(false);
    }
  };

  const logInteraction = async (postId: number, type: 'view' | 'reply' | 'reaction', value: string | null = null) => {
    if (!token) return;
    try {
      const res = await fetch(`${getApiUrl()}/interactions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ post_id: postId, type, value }),
      });
      checkAuthFailure(res.status);
    } catch { /* fire-and-forget */ }
  };

  const handleReact = (postId: number, reaction: string) => {
    logInteraction(postId, 'reaction', reaction);
    setPosts(prev => prev.map(p => p.id === postId ? { ...p, local_reaction: reaction } : p));
    setActiveReactionPostId(null);
    showHUD(`Reacted ${reaction}`);
  };

  const handleViewPost = (postId: number) => {
    logInteraction(postId, 'view');
    setPosts(prev => prev.map(p => p.id === postId ? { ...p, local_views: (p.local_views || 0) + 1 } : p));
    showHUD('View logged');
  };

  const handleCreatePost = async () => {
    if (!token || !postContent.trim()) return;
    setCreatingPost(true);
    try {
      const res = await fetch(`${getApiUrl()}/posts`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ content: postContent, image_url: postImageUrl.trim() || null, is_polished: postIsPolished }),
      });
      if (checkAuthFailure(res.status)) return;
      if (res.ok) {
        setPostContent(''); setPostImageUrl(''); setPostIsPolished(false);
        setShowComposer(false);
        showHUD('Post created! 🎉');
        fetchFeed(1);
      } else {
        const err = await res.json();
        Alert.alert('Error', err.message || 'Failed to create post.');
      }
    } catch {
      Alert.alert('Error', 'Network error creating post.');
    } finally {
      setCreatingPost(false);
    }
  };

  useEffect(() => { if (token) fetchFeed(1); }, [token, fetchFeed]);

  const loadMore = () => { if (hasMore && !loading && !isSearching) fetchFeed(page + 1); };

  // ── Sub-renders ────────────────────────────────────────────────────────────
  const AuthenticityBadge = ({ score }: { score: number }) => {
    const pct = Math.round(score * 100);
    const color = score >= 0.8 ? '#22C55E' : score >= 0.4 ? '#F59E0B' : '#EF4444';
    return (
      <View style={[styles.authBadge, { backgroundColor: color + '20', borderColor: color + '60' }]}>
        <View style={[styles.authDot, { backgroundColor: color }]} />
        <Text style={[styles.authBadgeText, { color }]}>{pct}%</Text>
      </View>
    );
  };

  // ── LOGIN SCREEN ───────────────────────────────────────────────────────────
  if (!token) {
    const isDark = scheme !== 'light';
    return (
      <SafeAreaView style={[styles.authRoot, { backgroundColor: isDark ? '#0A0C10' : '#F5F6FA' }]}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.authKAV}>
          <ScrollView contentContainerStyle={styles.authScroll} keyboardShouldPersistTaps="handled">

            {/* Brand */}
            <View style={styles.brandBlock}>
              <View style={styles.logoContainer}>
                {/* Left Node */}
                <View style={[styles.logoNode, { borderColor: '#3B82F6', marginRight: -10 }]} />
                {/* Right Node */}
                <View style={[styles.logoNode, { borderColor: '#10B981', marginLeft: -10 }]} />
                {/* Intersecting Core */}
                <View style={styles.logoCore} />
              </View>
              <Text style={[styles.brandName, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>TrueConnect</Text>
              <Text style={styles.brandTagline}>Authentic Connections Feed</Text>
            </View>

            {/* Card */}
            <View style={[styles.loginCard, { backgroundColor: isDark ? '#141720' : '#FFFFFF', borderColor: isDark ? '#1E2330' : '#E2E8F0' }]}>
              <Text style={[styles.loginCardTitle, { color: isDark ? '#F1F5F9' : '#0F172A' }]}>Sign In</Text>

              <Text style={[styles.fieldLabel, { color: isDark ? '#94A3B8' : '#64748B' }]}>Email</Text>
              <TextInput
                style={[styles.fieldInput, {
                  color: isDark ? '#F1F5F9' : '#0F172A',
                  backgroundColor: isDark ? '#0F1117' : '#F8FAFC',
                  borderColor: isDark ? '#1E2330' : '#E2E8F0',
                }]}
                value={email}
                onChangeText={setEmail}
                placeholder="you@trueconnect.com"
                placeholderTextColor={isDark ? '#334155' : '#CBD5E1'}
                autoCapitalize="none"
                keyboardType="email-address"
              />

              <Text style={[styles.fieldLabel, { color: isDark ? '#94A3B8' : '#64748B' }]}>Password</Text>
              <TextInput
                style={[styles.fieldInput, {
                  color: isDark ? '#F1F5F9' : '#0F172A',
                  backgroundColor: isDark ? '#0F1117' : '#F8FAFC',
                  borderColor: isDark ? '#1E2330' : '#E2E8F0',
                }]}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="••••••••"
                placeholderTextColor={isDark ? '#334155' : '#CBD5E1'}
              />

              {authError && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorBoxText}>⚠️ {authError}</Text>
                </View>
              )}

              <TouchableOpacity
                style={[styles.signInBtn, loggingIn && { opacity: 0.7 }]}
                onPress={handleLogin}
                disabled={loggingIn}
                activeOpacity={0.85}
              >
                {loggingIn
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={styles.signInBtnText}>Sign In</Text>}
              </TouchableOpacity>
            </View>

            {/* Quick accounts */}
            <View style={[styles.quickAccounts, { backgroundColor: isDark ? '#141720' : '#FFFFFF', borderColor: isDark ? '#1E2330' : '#E2E8F0' }]}>
              <Text style={[styles.quickTitle, { color: isDark ? '#64748B' : '#94A3B8' }]}>DEMO ACCOUNTS</Text>
              {[
                { name: 'Manish Borikar', email: 'manish@trueconnect.com' },
                { name: 'Jane Doe', email: 'jane@trueconnect.com' },
              ].map(acc => (
                <TouchableOpacity
                  key={acc.email}
                  style={[styles.quickChip, { backgroundColor: isDark ? '#0F1117' : '#F8FAFC', borderColor: isDark ? '#1E2330' : '#E2E8F0' }]}
                  onPress={() => { setEmail(acc.email); setPassword('password'); }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.quickChipAvatar}>{acc.name.charAt(0)}</Text>
                  <View>
                    <Text style={[styles.quickChipName, { color: isDark ? '#F1F5F9' : '#0F172A' }]}>{acc.name}</Text>
                    <Text style={[styles.quickChipEmail, { color: isDark ? '#475569' : '#94A3B8' }]}>{acc.email}</Text>
                  </View>
                  <Text style={styles.quickChipArrow}>›</Text>
                </TouchableOpacity>
              ))}
            </View>

          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ── FEED SCREEN ────────────────────────────────────────────────────────────
  const isDark = scheme !== 'light';

  const ListHeader = (
    <View style={styles.feedHeader}>
      {/* Search bar */}
      <View style={[styles.searchRow, { backgroundColor: isDark ? '#141720' : '#F1F5F9', borderColor: isDark ? '#1E2330' : '#E2E8F0' }]}>
        <Text style={[styles.searchIcon, { color: isDark ? '#475569' : '#94A3B8' }]}>🔍</Text>
        <TextInput
          style={[styles.searchInput, { color: isDark ? '#F1F5F9' : '#0F172A' }]}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Semantic search (e.g. travel, coffee…)"
          placeholderTextColor={isDark ? '#334155' : '#CBD5E1'}
          returnKeyType="search"
          onSubmitEditing={handleSearch}
        />
        {isSearching ? (
          <TouchableOpacity onPress={() => { setSearchQuery(''); setIsSearching(false); fetchFeed(1); }} style={styles.searchAction}>
            <Text style={styles.searchActionReset}>✕ Reset</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={handleSearch} style={styles.searchAction}>
            <Text style={styles.searchActionGo}>Search</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Compose toggle */}
      <TouchableOpacity
        style={[styles.composerToggle, { backgroundColor: isDark ? '#141720' : '#FFFFFF', borderColor: isDark ? '#1E2330' : '#E2E8F0' }]}
        onPress={() => setShowComposer(v => !v)}
        activeOpacity={0.8}
      >
        <Image
          source={{ uri: avatarUri(currentUser?.name ?? 'U', currentUser?.avatar_url ?? null) }}
          style={{ width: 36, height: 36, borderRadius: 10 }}
        />
        <Text style={[styles.composerPrompt, { color: isDark ? '#475569' : '#94A3B8' }]}>
          What's authentic today?
        </Text>
        <Text style={[styles.composerToggleIcon, { color: isDark ? '#3B82F6' : '#2563EB' }]}>
          {showComposer ? '▲' : '✏️'}
        </Text>
      </TouchableOpacity>

      {/* Expanded composer */}
      {showComposer && (
        <View style={[styles.composerCard, { backgroundColor: isDark ? '#141720' : '#FFFFFF', borderColor: isDark ? '#1E2330' : '#E2E8F0' }]}>
          <TextInput
            style={[styles.composerTextArea, {
              color: isDark ? '#F1F5F9' : '#0F172A',
              backgroundColor: isDark ? '#0F1117' : '#F8FAFC',
              borderColor: isDark ? '#1E2330' : '#E2E8F0',
            }]}
            value={postContent}
            onChangeText={setPostContent}
            placeholder="Share something real. Hype words reduce authenticity score."
            placeholderTextColor={isDark ? '#334155' : '#CBD5E1'}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
          <TextInput
            style={[styles.composerUrlInput, {
              color: isDark ? '#F1F5F9' : '#0F172A',
              backgroundColor: isDark ? '#0F1117' : '#F8FAFC',
              borderColor: isDark ? '#1E2330' : '#E2E8F0',
            }]}
            value={postImageUrl}
            onChangeText={setPostImageUrl}
            placeholder="Image URL (optional)"
            placeholderTextColor={isDark ? '#334155' : '#CBD5E1'}
          />
          <View style={styles.composerFooter}>
            <View style={styles.polishedToggle}>
              <View>
                <Text style={[styles.polishedLabel, { color: isDark ? '#F1F5F9' : '#0F172A' }]}>Filtered / Edited</Text>
                <Text style={[styles.polishedSub, { color: isDark ? '#475569' : '#94A3B8' }]}>−40% authenticity</Text>
              </View>
              <Switch
                value={postIsPolished}
                onValueChange={setPostIsPolished}
                trackColor={{ false: isDark ? '#1E2330' : '#E2E8F0', true: '#3B82F6' }}
                thumbColor="#FFFFFF"
              />
            </View>
            <TouchableOpacity
              style={[styles.postBtn, (!postContent.trim() || creatingPost) && { opacity: 0.5 }]}
              onPress={handleCreatePost}
              disabled={creatingPost || !postContent.trim()}
              activeOpacity={0.85}
            >
              {creatingPost ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.postBtnText}>Post</Text>}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Search mode label */}
      {isSearching && (
        <View style={styles.searchModeLabel}>
          <Text style={[styles.searchModeLabelText, { color: isDark ? '#94A3B8' : '#64748B' }]}>
            Semantic results for "{searchQuery}"
          </Text>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={[styles.feedRoot, { backgroundColor: isDark ? '#0A0C10' : '#F5F6FA' }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      {/* HUD Toast */}
      {hudMessage && (
        <View style={styles.hudToast}>
          <Text style={styles.hudToastText}>{hudMessage}</Text>
        </View>
      )}

      {/* Top header — sits below status bar on Android */}
      <View style={[
        styles.topBar,
        {
          backgroundColor: isDark ? '#0D0F14' : '#FFFFFF',
          borderBottomColor: isDark ? '#1E2330' : '#E2E8F0',
          paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) + 8 : 14,
        },
      ]}>
        {/* Left: initials avatar + name */}
        <View style={styles.topBarLeft}>
          <Image
            source={{ uri: avatarUri(currentUser?.name ?? 'U', currentUser?.avatar_url ?? null) }}
            style={{ width: 42, height: 42, borderRadius: 13 }}
          />
          <View style={styles.topBarMeta}>
            <Text style={[styles.topBarName, { color: isDark ? '#F1F5F9' : '#0F172A' }]} numberOfLines={1}>
              {currentUser?.name}
            </Text>
            <View style={styles.topBarStatus}>
              <View style={styles.activeDot} />
              <Text style={[styles.topBarStatusText, { color: isDark ? '#22C55E' : '#16A34A' }]}>Active now</Text>
            </View>
          </View>
        </View>

        {/* Right: logout */}
        <TouchableOpacity
          style={[styles.logoutChip, { backgroundColor: isDark ? '#1A0E0E' : '#FEF2F2', borderColor: isDark ? '#5C1A1A' : '#FECACA' }]}
          onPress={handleLogout}
          activeOpacity={0.8}
        >
          <Text style={styles.logoutChipText}>Log out</Text>
        </TouchableOpacity>
      </View>

      {/* Feed list */}
      <FlatList
        data={posts}
        keyExtractor={item => item.id.toString()}
        onRefresh={() => fetchFeed(1, true)}
        refreshing={refreshing}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.flatListContent}
        ListHeaderComponent={ListHeader}
        renderItem={({ item }) => (
          <TouchableOpacity
            activeOpacity={0.92}
            style={[styles.postCard, { backgroundColor: isDark ? '#141720' : '#FFFFFF', borderColor: isDark ? '#1E2330' : '#E2E8F0' }]}
            onPress={() => handleViewPost(item.id)}
          >
            {/* Author row */}
            <View style={styles.postAuthorRow}>
              <Image
                source={{ uri: avatarUri(item.author.name, item.author.avatar_url) }}
                style={{ width: 40, height: 40, borderRadius: 12 }}
              />
              <View style={styles.postAuthorMeta}>
                <Text style={[styles.postAuthorName, { color: isDark ? '#F1F5F9' : '#0F172A' }]}>{item.author.name}</Text>
                <Text style={[styles.postTime, { color: isDark ? '#475569' : '#94A3B8' }]}>{timeAgo(item.created_at)}</Text>
              </View>
              <AuthenticityBadge score={item.authenticity_score} />
            </View>

            {/* Content */}
            <Text style={[styles.postContent, { color: isDark ? '#CBD5E1' : '#1E293B' }]}>{item.content}</Text>

            {/* Image */}
            {item.image_url && (
              <Image source={{ uri: item.image_url }} style={styles.postImage} contentFit="cover" />
            )}

            {/* Score HUD */}
            <View style={[styles.scoreHud, { borderTopColor: isDark ? '#1E2330' : '#F1F5F9' }]}>
              {item.ranking_score != null && (
                <Text style={[styles.scoreChip, { color: isDark ? '#475569' : '#94A3B8' }]}>
                  🏆 {parseFloat(String(item.ranking_score)).toFixed(3)}
                </Text>
              )}
              {item.similarity != null && (
                <Text style={[styles.scoreChip, { color: isDark ? '#475569' : '#94A3B8' }]}>
                  🔍 {parseFloat(String(item.similarity)).toFixed(3)}
                </Text>
              )}
              <Text style={[styles.scoreChip, { color: isDark ? '#475569' : '#94A3B8' }]}>
                👁 {item.local_views ?? 0}
              </Text>
            </View>

            {/* Reactions */}
            <View style={styles.reactRow}>
              <TouchableOpacity
                onPress={() => setActiveReactionPostId(activeReactionPostId === item.id ? null : item.id)}
                style={[styles.reactBtn, {
                  backgroundColor: item.local_reaction
                    ? (isDark ? '#1E3A5F' : '#DBEAFE')
                    : (isDark ? '#0F1117' : '#F8FAFC'),
                  borderColor: item.local_reaction ? '#3B82F6' : (isDark ? '#1E2330' : '#E2E8F0'),
                }]}
                activeOpacity={0.8}
              >
                <Text style={[styles.reactBtnText, { color: item.local_reaction ? '#3B82F6' : (isDark ? '#64748B' : '#94A3B8') }]}>
                  {item.local_reaction ?? '👏 React'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Emoji picker */}
            {activeReactionPostId === item.id && (
              <View style={[styles.emojiPicker, { backgroundColor: isDark ? '#0F1117' : '#FFFFFF', borderColor: isDark ? '#1E2330' : '#E2E8F0' }]}>
                {['👏', '❤️', '😮', '🧠', '☕'].map(emoji => (
                  <TouchableOpacity key={emoji} style={styles.emojiBtn} onPress={() => handleReact(item.id, emoji)}>
                    <Text style={styles.emojiBtnText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          loading ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color="#3B82F6" />
              <Text style={[styles.centerStateText, { color: isDark ? '#475569' : '#94A3B8' }]}>Loading feed…</Text>
            </View>
          ) : feedError ? (
            <View style={styles.centerState}>
              <Text style={styles.errorStateTitle}>Something went wrong</Text>
              <Text style={[styles.centerStateText, { color: isDark ? '#475569' : '#94A3B8' }]}>{feedError}</Text>
              <TouchableOpacity style={styles.retryBtn} onPress={() => fetchFeed(1)}>
                <Text style={styles.retryBtnText}>Try Again</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.centerState}>
              <Text style={styles.emptyStateEmoji}>🌱</Text>
              <Text style={[styles.emptyStateTitle, { color: isDark ? '#F1F5F9' : '#0F172A' }]}>No posts yet</Text>
              <Text style={[styles.centerStateText, { color: isDark ? '#475569' : '#94A3B8' }]}>Be the first to share something authentic.</Text>
            </View>
          )
        }
        ListFooterComponent={
          hasMore && !loading && !isSearching ? (
            <View style={styles.footerLoader}>
              <ActivityIndicator color="#3B82F6" />
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  // ── Auth ──
  authRoot: { flex: 1 },
  authKAV: { flex: 1 },
  authScroll: { flexGrow: 1, justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },

  brandBlock: { alignItems: 'center', marginBottom: Spacing.two },
  logoContainer: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: '#111827',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
    position: 'relative',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
  logoNode: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 4,
    backgroundColor: 'transparent',
  },
  logoCore: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#60A5FA',
    position: 'absolute',
  },
  brandName: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  brandTagline: { fontSize: 14, color: '#3B82F6', fontWeight: '500', marginTop: 2 },

  loginCard: {
    borderRadius: 20, borderWidth: 1, padding: Spacing.four,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 4,
  },
  loginCardTitle: { fontSize: 22, fontWeight: '700', marginBottom: Spacing.three, letterSpacing: -0.3 },

  fieldLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0.4, marginBottom: 6, marginTop: 12 },
  fieldInput: {
    height: 52, borderRadius: 12, borderWidth: 1, paddingHorizontal: Spacing.three,
    fontSize: 15, fontWeight: '500',
  },

  errorBox: { marginTop: 12, padding: Spacing.two, backgroundColor: '#FEF2F2', borderRadius: 8, borderWidth: 1, borderColor: '#FECACA' },
  errorBoxText: { color: '#DC2626', fontSize: 13, fontWeight: '500' },

  signInBtn: {
    height: 52, backgroundColor: '#3B82F6', borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginTop: 20,
    shadowColor: '#3B82F6', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
  },
  signInBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', letterSpacing: 0.2 },

  quickAccounts: { borderRadius: 16, borderWidth: 1, padding: Spacing.three, gap: Spacing.two },
  quickTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginBottom: 4 },
  quickChip: {
    flexDirection: 'row', alignItems: 'center', padding: Spacing.two, borderRadius: 12,
    borderWidth: 1, gap: Spacing.two,
  },
  quickChipAvatar: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: '#3B82F6',
    textAlign: 'center', lineHeight: 36, fontSize: 15, fontWeight: '700', color: '#FFFFFF',
    overflow: 'hidden',
  },
  quickChipName: { fontSize: 14, fontWeight: '600' },
  quickChipEmail: { fontSize: 12, marginTop: 1 },
  quickChipArrow: { marginLeft: 'auto', fontSize: 20, color: '#3B82F6', fontWeight: '300' },

  // ── Feed ──
  feedRoot: { flex: 1 },
  flatListContent: { paddingBottom: 32 },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  topBarLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, marginRight: 12 },
  topBarMeta: { flex: 1 },
  topBarName: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  topBarStatus: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  activeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#22C55E' },
  topBarStatusText: { fontSize: 12, fontWeight: '500' },
  logoutChip: {
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1,
    flexShrink: 0,
  },
  logoutChipText: { color: '#EF4444', fontSize: 13, fontWeight: '600' },

  hudToast: {
    position: 'absolute', top: 70, alignSelf: 'center', zIndex: 999,
    backgroundColor: 'rgba(15,18,30,0.92)', paddingVertical: 10, paddingHorizontal: Spacing.four,
    borderRadius: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8,
  },
  hudToastText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },

  feedHeader: { padding: Spacing.three, gap: Spacing.two },

  searchRow: {
    height: 48, borderRadius: 14, borderWidth: 1, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: Spacing.two,
  },
  searchIcon: { fontSize: 16, marginRight: 6 },
  searchInput: { flex: 1, fontSize: 14, fontWeight: '400' },
  searchAction: { paddingLeft: Spacing.two },
  searchActionGo: { color: '#3B82F6', fontSize: 13, fontWeight: '700' },
  searchActionReset: { color: '#EF4444', fontSize: 13, fontWeight: '700' },

  composerToggle: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.two,
    padding: Spacing.two, borderRadius: 14, borderWidth: 1,
  },
  composerAvatar: {
    width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center',
  },
  composerAvatarText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  composerPrompt: { flex: 1, fontSize: 14, fontWeight: '400' },
  composerToggleIcon: { fontSize: 16 },

  composerCard: { borderRadius: 16, borderWidth: 1, padding: Spacing.three, gap: Spacing.two },
  composerTextArea: {
    minHeight: 80, borderRadius: 10, borderWidth: 1, padding: Spacing.two,
    fontSize: 14, lineHeight: 20, fontWeight: '400',
  },
  composerUrlInput: {
    height: 40, borderRadius: 10, borderWidth: 1, paddingHorizontal: Spacing.two, fontSize: 13,
  },
  composerFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  polishedToggle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flex: 1 },
  polishedLabel: { fontSize: 13, fontWeight: '600' },
  polishedSub: { fontSize: 11, marginTop: 1 },
  postBtn: {
    paddingHorizontal: Spacing.three, height: 40, backgroundColor: '#3B82F6',
    borderRadius: 10, justifyContent: 'center', alignItems: 'center',
    shadowColor: '#3B82F6', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 6, elevation: 4,
  },
  postBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },

  searchModeLabel: { paddingHorizontal: Spacing.one, paddingTop: 4 },
  searchModeLabelText: { fontSize: 13, fontWeight: '500' },

  postCard: {
    marginHorizontal: Spacing.three, marginBottom: Spacing.two, borderRadius: 16, borderWidth: 1,
    padding: Spacing.three, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
  },
  postAuthorRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: Spacing.two },
  postAvatar: { width: 40, height: 40, borderRadius: 12 },
  postAuthorMeta: { flex: 1 },
  postAuthorName: { fontSize: 15, fontWeight: '700', letterSpacing: -0.1 },
  postTime: { fontSize: 12, marginTop: 2 },

  authBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20, borderWidth: 1,
  },
  authDot: { width: 6, height: 6, borderRadius: 3 },
  authBadgeText: { fontSize: 11, fontWeight: '700' },

  postContent: { fontSize: 15, lineHeight: 22, marginBottom: 10 },
  postImage: { width: '100%', height: 200, borderRadius: 12, marginBottom: 10 },

  scoreHud: {
    flexDirection: 'row', gap: Spacing.two, borderTopWidth: 1, paddingTop: 10, marginBottom: 6,
  },
  scoreChip: { fontSize: 11, fontWeight: '500' },

  reactRow: { flexDirection: 'row', gap: Spacing.two, marginTop: 4 },
  reactBtn: {
    paddingHorizontal: Spacing.two, paddingVertical: 6, borderRadius: 8, borderWidth: 1,
  },
  reactBtnText: { fontSize: 13, fontWeight: '600' },

  emojiPicker: {
    flexDirection: 'row', marginTop: 8, borderRadius: 16, borderWidth: 1,
    padding: 6, gap: 2, alignSelf: 'flex-start',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 8, elevation: 6,
  },
  emojiBtn: { padding: 8 },
  emojiBtnText: { fontSize: 22 },

  centerState: { padding: Spacing.six, alignItems: 'center', gap: Spacing.two },
  centerStateText: { fontSize: 14, textAlign: 'center' },
  errorStateTitle: { fontSize: 17, fontWeight: '700', color: '#EF4444' },
  emptyStateEmoji: { fontSize: 36 },
  emptyStateTitle: { fontSize: 17, fontWeight: '700' },
  retryBtn: {
    paddingHorizontal: Spacing.four, paddingVertical: 10, backgroundColor: '#3B82F6', borderRadius: 10, marginTop: 4,
  },
  retryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },

  footerLoader: { paddingVertical: Spacing.four, alignItems: 'center' },
});

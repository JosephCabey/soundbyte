/**
 * pages.config.js - Page routing configuration
 * 
 * This file is AUTO-GENERATED. Do not add imports or modify PAGES manually.
 * Pages are auto-registered when you create files in the ./pages/ folder.
 * 
 * THE ONLY EDITABLE VALUE: mainPage
 * This controls which page is the landing page (shown when users visit the app).
 * 
 * Example file structure:
 * 
 *   import HomePage from './pages/HomePage';
 *   import Dashboard from './pages/Dashboard';
 *   import Settings from './pages/Settings';
 *   
 *   export const PAGES = {
 *       "HomePage": HomePage,
 *       "Dashboard": Dashboard,
 *       "Settings": Settings,
 *   }
 *   
 *   export const pagesConfig = {
 *       mainPage: "HomePage",
 *       Pages: PAGES,
 *   };
 * 
 * Example with Layout (wraps all pages):
 *
 *   import Home from './pages/Home';
 *   import Settings from './pages/Settings';
 *   import __Layout from './Layout.jsx';
 *
 *   export const PAGES = {
 *       "Home": Home,
 *       "Settings": Settings,
 *   }
 *
 *   export const pagesConfig = {
 *       mainPage: "Home",
 *       Pages: PAGES,
 *       Layout: __Layout,
 *   };
 *
 * To change the main page from HomePage to Dashboard, use find_replace:
 *   Old: mainPage: "HomePage",
 *   New: mainPage: "Dashboard",
 *
 * The mainPage value must match a key in the PAGES object exactly.
 */
import AIChannelStudio from './pages/AIChannelStudio';
import AdminBackfill from './pages/AdminBackfill';
import AdminDiagnostics from './pages/AdminDiagnostics';
import AdminUsers from './pages/AdminUsers';
import AppSettings from './pages/AppSettings';
import ByteDetail from './pages/ByteDetail';
import BytePermalink from './pages/BytePermalink';
import ChannelPage from './pages/ChannelPage';
import ClaimProfile from './pages/ClaimProfile';
import ContentModeration from './pages/ContentModeration';
import Demo from './pages/Demo';
import Diagnostics from './pages/Diagnostics';
import Drafts from './pages/Drafts';
import EditorStudio from './pages/EditorStudio';
import EnterTheWave from './pages/EnterTheWave';
import Explore from './pages/Explore';
import FollowersList from './pages/FollowersList';
import FollowingList from './pages/FollowingList';
import FoundersDashboard from './pages/FoundersDashboard';
import GlobalChannelRegistry from './pages/GlobalChannelRegistry';
import HashtagFeed from './pages/HashtagFeed';
import Home from './pages/Home';
import InviteManagement from './pages/InviteManagement';
import Landing from './pages/Landing';
import MyChannels from './pages/MyChannels';
import PlaybackHistory from './pages/PlaybackHistory';
import PlaylistDetail from './pages/PlaylistDetail';
import Playlists from './pages/Playlists';
import PreviewMode from './pages/PreviewMode';
import Privacy from './pages/Privacy';
import Profile from './pages/Profile';
import PublicHandle from './pages/PublicHandle';
import PublicHome from './pages/PublicHome';
import PublicUserProfile from './pages/PublicUserProfile';
import Record from './pages/Record';
import ShareByte from './pages/ShareByte';
import Terms from './pages/Terms';
import TestBytes from './pages/TestBytes';
import UserAnalytics from './pages/UserAnalytics';
import UserManagement from './pages/UserManagement';
import __Layout from './Layout.jsx';


export const PAGES = {
    "AIChannelStudio": AIChannelStudio,
    "AdminBackfill": AdminBackfill,
    "AdminDiagnostics": AdminDiagnostics,
    "AdminUsers": AdminUsers,
    "AppSettings": AppSettings,
    "ByteDetail": ByteDetail,
    "BytePermalink": BytePermalink,
    "ChannelPage": ChannelPage,
    "ClaimProfile": ClaimProfile,
    "ContentModeration": ContentModeration,
    "Demo": Demo,
    "Diagnostics": Diagnostics,
    "Drafts": Drafts,
    "EditorStudio": EditorStudio,
    "EnterTheWave": EnterTheWave,
    "Explore": Explore,
    "FollowersList": FollowersList,
    "FollowingList": FollowingList,
    "FoundersDashboard": FoundersDashboard,
    "GlobalChannelRegistry": GlobalChannelRegistry,
    "HashtagFeed": HashtagFeed,
    "Home": Home,
    "InviteManagement": InviteManagement,
    "Landing": Landing,
    "MyChannels": MyChannels,
    "PlaybackHistory": PlaybackHistory,
    "PlaylistDetail": PlaylistDetail,
    "Playlists": Playlists,
    "PreviewMode": PreviewMode,
    "Privacy": Privacy,
    "Profile": Profile,
    "PublicHandle": PublicHandle,
    "PublicHome": PublicHome,
    "PublicUserProfile": PublicUserProfile,
    "Record": Record,
    "ShareByte": ShareByte,
    "Terms": Terms,
    "TestBytes": TestBytes,
    "UserAnalytics": UserAnalytics,
    "UserManagement": UserManagement,
}

export const pagesConfig = {
    mainPage: "Landing",
    Pages: PAGES,
    Layout: __Layout,
};